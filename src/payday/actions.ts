// 월급날: 주기 만들기, 이체 완료 체크/취소, [이번 달은 이미 나눴어요]

import { db } from '../db/db'
import type { Distribution } from '../db/types'
import { planCycles } from '../lib/cycles'
import { addDays, type DateStr } from '../lib/date'
import { applyPayment } from '../lib/loan'
import { formatWon } from '../lib/money'
import { adjustForFixedTotal, planFixedPayments } from '../lib/fixedPayment'
import { previewPaydayChange, type Cycle, type PaydayRule } from '../lib/payCycle'

/** 오늘까지 필요한 급여 주기와 분배 목록을 만든다 (앱을 열 때마다 호출) */
export async function ensureCycles(today: DateStr): Promise<void> {
  const tables = [db.payCycles, db.distributions, db.salaryProfile, db.allocationRules, db.fixedExpenses, db.fixedPayments, db.accounts]
  await db.transaction('rw', tables, async () => {
    const profile = await db.salaryProfile.get('me')
    const rules = await db.allocationRules.toArray()
    if (!profile || rules.length === 0) return
    const last = (await db.payCycles.orderBy('id').last()) ?? null
    const planned = planCycles(today, last ? { start: last.id, end: last.endDate } : null, profile.history, rules)
    for (const p of planned) {
      await db.payCycles.add({ id: p.cycle.start, endDate: p.cycle.end, salary: p.salary, closed: false, isFirst: p.isFirst || undefined })
      await db.distributions.bulkAdd(
        p.items.map((i) => ({ id: crypto.randomUUID(), cycleId: p.cycle.start, accountId: i.accountId, amount: i.amount, checked: false })),
      )
      await createFixedPayments(p.cycle)
    }
    // 고정비 납부 기능 전에 만든 주기도 목록을 채운다
    const latest = await db.payCycles.orderBy('id').last()
    if (latest && (await db.fixedPayments.where('cycleId').equals(latest.id).count()) === 0) {
      await createFixedPayments({ start: latest.id, end: latest.endDate })
    }
  })
}

/**
 * 주기의 고정비 납부 목록을 만들고(연간 지출은 매번 다시 계산, 결정 1),
 * 고정비 합계가 분배액과 다르면 고정비·생활비 분배액을 조정한다. 둘 중 하나라도 이미 체크했으면 조정하지 않는다.
 */
async function createFixedPayments(cycle: Cycle): Promise<void> {
  const expenses = await db.fixedExpenses.orderBy('order').toArray()
  const rows = planFixedPayments(expenses, cycle, await db.fixedPayments.toArray())
  if (rows.length === 0) return
  await db.fixedPayments.bulkAdd(rows.map((r) => ({ ...r, id: crypto.randomUUID(), paid: false, paidAmount: 0 })))

  const accounts = await db.accounts.toArray()
  const fixedAcc = accounts.find((a) => a.subtype === 'fixed')
  const livingAcc = accounts.find((a) => a.subtype === 'living')
  if (!fixedAcc || !livingAcc) return
  const dists = await db.distributions.where('cycleId').equals(cycle.start).toArray()
  const fixedD = dists.find((d) => d.accountId === fixedAcc.id)
  const livingD = dists.find((d) => d.accountId === livingAcc.id)
  if (fixedD?.checked || livingD?.checked) return
  const total = rows.reduce((s, r) => s + r.plannedAmount, 0)
  const next = adjustForFixedTotal(fixedD?.amount ?? 0, livingD?.amount ?? 0, total)
  if (next.delta === 0) return
  const put = async (accountId: string, existing: Distribution | undefined, amount: number) => {
    if (existing && amount === 0) await db.distributions.delete(existing.id)
    else if (existing) await db.distributions.update(existing.id, { amount })
    else if (amount > 0) await db.distributions.add({ id: crypto.randomUUID(), cycleId: cycle.start, accountId, amount, checked: false })
  }
  await put(fixedAcc.id, fixedD, next.fixed)
  await put(livingAcc.id, livingD, next.living)
  await db.payCycles.update(cycle.start, { fixedAdjust: next.delta })
}

/**
 * 이체 완료 체크/취소. 통장 잔액(대출은 남은 원금)에 반영하거나 되돌린다.
 * 문제가 있으면 안내 문구를 돌려준다.
 */
export async function setDistributionChecked(id: string, checked: boolean): Promise<string | null> {
  return db.transaction('rw', [db.distributions, db.accounts, db.loans], async () => {
    const d = await db.distributions.get(id)
    if (!d || d.checked === checked) return null
    const account = await db.accounts.get(d.accountId)
    if (!account) return '통장을 찾을 수 없어요.'

    if (!checked && d.preApplied) {
      await db.distributions.update(id, { checked: false, preApplied: undefined, checkedAt: undefined })
      return null
    }

    if (account.subtype === 'debt') {
      const loan = await db.loans.get(account.id)
      if (!loan) return '대출 정보를 찾을 수 없어요.'
      if (checked) {
        const step = applyPayment(loan.principal, loan.rate, d.amount)
        await db.loans.update(loan.accountId, {
          principal: step.newPrincipal,
          totalInterestPaid: loan.totalInterestPaid + step.interestPart,
          totalPrincipalPaid: loan.totalPrincipalPaid + step.principalPart,
        })
        await db.distributions.update(id, {
          checked: true,
          checkedAt: new Date().toISOString(),
          interestPart: step.interestPart,
          principalPart: step.principalPart,
        })
      } else {
        const interest = d.interestPart ?? 0
        const principal = d.principalPart ?? 0
        await db.loans.update(loan.accountId, {
          principal: loan.principal + principal,
          totalInterestPaid: loan.totalInterestPaid - interest,
          totalPrincipalPaid: loan.totalPrincipalPaid - principal,
        })
        await db.distributions.update(id, { checked: false, checkedAt: undefined, interestPart: undefined, principalPart: undefined })
      }
      return null
    }

    if (!checked && account.kind === 'cash' && account.balance < d.amount) {
      return `${account.name}에서 이미 ${formatWon(d.amount - account.balance)}을 써서 체크를 취소할 수 없어요.`
    }
    await db.accounts.update(account.id, { balance: account.balance + (checked ? d.amount : -d.amount) })
    await db.distributions.update(id, { checked, checkedAt: checked ? new Date().toISOString() : undefined })
    return null
  })
}

/**
 * 이번 주기 월급과 통장별 금액을 바꾼다 (이번 주기만, 분배 규칙은 그대로).
 * 체크한 항목이 있으면 잔액이 꼬이지 않게 바꾸지 않는다.
 */
export async function saveCycleAllocation(cycleId: DateStr, salary: number, amounts: Record<string, number>): Promise<string | null> {
  return db.transaction('rw', [db.payCycles, db.distributions], async () => {
    const existing = await db.distributions.where('cycleId').equals(cycleId).toArray()
    if (existing.some((d) => d.checked)) return '체크한 항목이 있어요. 먼저 체크를 모두 취소한 뒤 바꿔 주세요.'
    await db.payCycles.update(cycleId, { salary })
    for (const [accountId, amount] of Object.entries(amounts)) {
      const d = existing.find((x) => x.accountId === accountId)
      if (d && amount === 0) await db.distributions.delete(d.id)
      else if (d) await db.distributions.update(d.id, { amount })
      else if (amount > 0) await db.distributions.add({ id: crypto.randomUUID(), cycleId, accountId, amount, checked: false })
    }
    return null
  })
}

/**
 * 월급일 변경: 이번 주기는 새 월급일 전날에 끝나고, 다음 주기부터 새 월급일을 쓴다.
 */
export async function changePayday(cycleId: DateStr, today: DateStr, rule: PaydayRule): Promise<void> {
  await db.transaction('rw', [db.payCycles, db.salaryProfile], async () => {
    const cycle = await db.payCycles.get(cycleId)
    const profile = await db.salaryProfile.get('me')
    if (!cycle || !profile) return
    const preview = previewPaydayChange({ start: cycle.id, end: cycle.endDate }, today, rule)
    const latest = profile.history.at(-1)!
    const history = profile.history.filter((h) => h.effectiveFrom < preview.nextStart)
    history.push({ effectiveFrom: preview.nextStart, netPay: latest.netPay, payday: rule.payday, weekendAdjust: rule.weekendAdjust })
    await db.payCycles.update(cycleId, { endDate: preview.cycle.end })
    await db.salaryProfile.update('me', { history })
  })
  await ensureCycles(today)
}

/** 이번만 다음 월급일 조정 (공휴일 등): 이번 주기는 그 전날에 끝난다. 그다음부터는 원래 월급일로 돌아간다. */
export async function adjustNextPayday(cycleId: DateStr, nextPayday: DateStr, today: DateStr): Promise<void> {
  if (nextPayday <= cycleId) return
  await db.payCycles.update(cycleId, { endDate: addDays(nextPayday, -1) })
  await ensureCycles(today)
}

/** [이번 달은 이미 나눴어요]: 남은 항목을 잔액 변화 없이 완료 처리 */
export async function markCyclePreApplied(cycleId: DateStr): Promise<void> {
  const now = new Date().toISOString()
  await db.distributions
    .where('cycleId')
    .equals(cycleId)
    .filter((d: Distribution) => !d.checked)
    .modify({ checked: true, preApplied: true, checkedAt: now })
}
