// 설정 > 분배 설정, 통장 관리, 고정비·연간 지출, 지출 카테고리, 기본 설정: 저장 동작

import { db, getSettings } from '../db/db'
import type { Account, FixedExpense, Settings } from '../db/types'
import { entryAt } from '../lib/cycles'
import { categoryDeleteBlock, checkCategoryName, cycleFixedTotal, fixedOverPay, syncPlan } from '../lib/fixedSettings'
import type { Cycle } from '../lib/payCycle'
import { addDays, type DateStr } from '../lib/date'
import { accountDeleteBlock, historyWithNetPay, moveInOrder, rulesWith } from '../lib/settings'
import { draftToRecords } from '../onboarding/finish'
import type { DraftAccount } from '../onboarding/draft'
import { saveCycleAllocation } from '../payday/actions'

/**
 * 분배 설정 저장. from='current'면 이번 주기 분배 목록도 바꾸고(체크한 항목이 없을 때만),
 * 'next'면 다음 주기부터 적용한다. 월 실수령액도 같은 시점부터 바뀐다.
 */
export async function saveAllocationSettings(
  current: { id: DateStr; endDate: DateStr },
  from: 'current' | 'next',
  netPay: number,
  amounts: Record<string, number>,
): Promise<string | null> {
  const effective = from === 'current' ? current.id : addDays(current.endDate, 1)
  if (from === 'current') {
    const problem = await saveCycleAllocation(current.id, netPay, amounts)
    if (problem) return problem
  }
  await db.transaction('rw', [db.allocationRules, db.salaryProfile], async () => {
    const rules = await db.allocationRules.toArray()
    const rule = { id: crypto.randomUUID(), effectiveFrom: effective, items: Object.entries(amounts).map(([accountId, amount]) => ({ accountId, amount })) }
    const next = rulesWith(rules, rule)
    await db.allocationRules.bulkDelete(rules.filter((r) => !next.includes(r)).map((r) => r.id))
    await db.allocationRules.add(rule)
    const profile = await db.salaryProfile.get('me')
    if (profile) await db.salaryProfile.update('me', { history: historyWithNetPay(profile.history, effective, netPay) })
  })
  return null
}

/** 통장 추가: 맨 아래에 붙인다. 분배 금액은 0원이라 분배 설정에서 정해야 한다. */
export async function addAccount(draft: DraftAccount): Promise<string> {
  return db.transaction('rw', [db.accounts, db.loans], async () => {
    const last = await db.accounts.orderBy('order').last()
    const { account, loan } = draftToRecords(draft, crypto.randomUUID(), (last?.order ?? 0) + 1)
    await db.accounts.add(account)
    if (loan) await db.loans.add(loan)
    return account.id
  })
}

/** 통장 정보 수정 (이름·상품명·이율·만기일). 잔액은 [실제 잔액 맞추기]로 바꾼다. */
export async function updateAccount(id: string, patch: Pick<Account, 'name' | 'productName' | 'rate' | 'maturityDate'>): Promise<void> {
  await db.transaction('rw', [db.accounts, db.loans], async () => {
    await db.accounts.update(id, patch)
    const loan = await db.loans.get(id)
    if (loan) await db.loans.update(id, { rate: patch.rate })
  })
}

/** 통장 순서 한 칸 옮기기 */
export async function moveAccount(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.accounts, async () => {
    const list = await db.accounts.orderBy('order').toArray()
    const ids = moveInOrder(
      list.map((a) => a.id),
      id,
      dir,
    )
    await Promise.all(ids.map((accountId, order) => db.accounts.update(accountId, { order })))
  })
}

/** 통장 삭제. 분배 금액, 이번 주기 미체크 이체, 연결된 목표가 남아 있으면 막는다. 대출 통장의 부채 목표는 함께 지운다. */
export async function deleteAccount(id: string, currentCycleId: DateStr | null): Promise<string | null> {
  return db.transaction('rw', [db.accounts, db.loans, db.allocationRules, db.distributions, db.goals], async () => {
    const a = await db.accounts.get(id)
    if (!a) return null
    const latest = await db.allocationRules.orderBy('effectiveFrom').last()
    const goals = await db.goals.filter((g) => g.accountId === id).toArray()
    const open = currentCycleId
      ? await db.distributions.where('cycleId').equals(currentCycleId).filter((d) => d.accountId === id && !d.checked).toArray()
      : []
    const block = accountDeleteBlock({
      name: a.name,
      deletable: a.deletable,
      ruleAmount: latest?.items.find((i) => i.accountId === id)?.amount ?? 0,
      openTransfer: open.reduce((s, d) => s + d.amount, 0),
      linkedGoals: goals.filter((g) => g.type !== 'debt').length,
    })
    if (block) return block
    await db.accounts.delete(id)
    await db.loans.delete(id)
    await db.goals.bulkDelete(goals.map((g) => g.id)) // 대출 통장의 부채 목표
    return null
  })
}

// ── 고정비·연간 지출 관리 ──

/** 항목을 바꾼 뒤 이번 주기 납부 목록을 맞춘다 (안 낸 줄만). 분배 금액은 그대로, 다음 주기에 자동으로 맞춘다. */
async function syncCurrentFixed(cycle: Cycle | null): Promise<void> {
  if (!cycle) return
  const expenses = await db.fixedExpenses.toArray()
  const all = await db.fixedPayments.toArray()
  const plan = syncPlan(expenses, cycle, all, all)
  await db.fixedPayments.bulkAdd(plan.add.map((r) => ({ ...r, id: crypto.randomUUID(), paid: false, paidAmount: 0 })))
  await Promise.all(plan.update.map((u) => db.fixedPayments.update(u.id, { plannedAmount: u.plannedAmount })))
  await db.fixedPayments.bulkDelete(plan.remove)
}

export type FixedInput = Pick<FixedExpense, 'kind' | 'name' | 'amount' | 'dueDay' | 'dueMonth'>

/** 고정비 항목 추가(id 없음)·수정. 고정비 합계가 월 실수령액보다 커지면 저장하지 않고 안내 문구를 돌려준다. */
export async function saveFixedExpense(cycle: Cycle | null, input: FixedInput, id?: string): Promise<string | null> {
  return db.transaction('rw', [db.fixedExpenses, db.fixedPayments, db.salaryProfile], async () => {
    const list = await db.fixedExpenses.orderBy('order').toArray()
    const record: FixedExpense = id
      ? { ...list.find((e) => e.id === id)!, ...input }
      : { ...input, id: crypto.randomUUID(), order: (list.at(-1)?.order ?? -1) + 1, active: true }
    const next = id ? list.map((e) => (e.id === id ? record : e)) : [...list, record]
    if (cycle) {
      const profile = await db.salaryProfile.get('me')
      const netPay = profile ? entryAt(profile.history, cycle.start).netPay : 0
      const problem = fixedOverPay(cycleFixedTotal(next, cycle, await db.fixedPayments.toArray()), netPay)
      if (problem) return problem
    }
    await db.fixedExpenses.put(record)
    await syncCurrentFixed(cycle)
    return null
  })
}

/** 고정비 항목 삭제. 이번 주기에 안 낸 줄도 지운다. 이미 낸 기록(통장 잔액)은 그대로 둔다. */
export async function deleteFixedExpense(cycle: Cycle | null, id: string): Promise<void> {
  await db.transaction('rw', [db.fixedExpenses, db.fixedPayments], async () => {
    await db.fixedExpenses.delete(id)
    await syncCurrentFixed(cycle)
  })
}


// ── 지출 카테고리 관리 ──

export async function saveCategory(name: string, id?: string): Promise<string | null> {
  return db.transaction('rw', db.categories, async () => {
    const list = await db.categories.orderBy('order').toArray()
    const problem = checkCategoryName(
      name,
      list.filter((c) => c.id !== id).map((c) => c.name),
    )
    if (problem) return problem
    if (id) await db.categories.update(id, { name: name.trim() })
    else await db.categories.add({ id: crypto.randomUUID(), name: name.trim(), order: (list.at(-1)?.order ?? -1) + 1, isFallback: false })
    return null
  })
}

export async function moveCategory(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    const ids = moveInOrder((await db.categories.orderBy('order').toArray()).map((c) => c.id), id, dir)
    await Promise.all(ids.map((cid, order) => db.categories.update(cid, { order })))
  })
}

/** 카테고리 삭제. 그 카테고리의 지출은 '기타'로 옮긴다. */
export async function deleteCategory(id: string): Promise<string | null> {
  return db.transaction('rw', [db.categories, db.transactions], async () => {
    const c = await db.categories.get(id)
    if (!c) return null
    const block = categoryDeleteBlock(c)
    if (block) return block
    const fallback = (await db.categories.toArray()).find((x) => x.isFallback)
    if (!fallback) return "'기타' 카테고리를 찾을 수 없어요."
    await db.transactions.where('categoryId').equals(id).modify({ categoryId: fallback.id })
    await db.categories.delete(id)
    return null
  })
}

// ── 기본 설정 ──

export async function saveMinLivingCost(value: number): Promise<void> {
  await db.salaryProfile.update('me', { minLivingCost: value })
}

/** 남은 생활비 기본 처리 방식. undefined면 매번 묻는다. */
export async function saveClosingDefault(rule: Settings['closingDefault']): Promise<void> {
  await getSettings()
  await db.settings.update('app', { closingDefault: rule })
}

/** 데이터 전체 삭제: 모든 표를 비우고 처음 실행 상태(온보딩 1단계)로 돌아간다. 저장소 보호 결과만 남긴다. */
export async function resetAllData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const persistGranted = (await db.settings.get('app'))?.persistGranted
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.settings.put({ id: 'app', onboardingStep: 1, dismissedBanners: [], persistGranted })
  })
}
