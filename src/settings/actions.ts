// 설정 > 분배 설정, 통장 관리: 저장 동작

import { db } from '../db/db'
import type { Account } from '../db/types'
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

/** 통장 삭제. 분배 금액이나 이번 주기 미체크 이체가 남아 있으면 막는다. */
export async function deleteAccount(id: string, currentCycleId: DateStr | null): Promise<string | null> {
  return db.transaction('rw', [db.accounts, db.loans, db.allocationRules, db.distributions], async () => {
    const a = await db.accounts.get(id)
    if (!a) return null
    const latest = await db.allocationRules.orderBy('effectiveFrom').last()
    const open = currentCycleId
      ? await db.distributions.where('cycleId').equals(currentCycleId).filter((d) => d.accountId === id && !d.checked).toArray()
      : []
    const block = accountDeleteBlock({
      name: a.name,
      deletable: a.deletable,
      ruleAmount: latest?.items.find((i) => i.accountId === id)?.amount ?? 0,
      openTransfer: open.reduce((s, d) => s + d.amount, 0),
    })
    if (block) return block
    await db.accounts.delete(id)
    await db.loans.delete(id)
    return null
  })
}
