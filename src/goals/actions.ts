// 목표: 저장·삭제·순서, 대출 목표 자동 생성, [적용](연결 통장 배분액을 월 필요액으로), 만기 후 옮기기

import { db } from '../db/db'
import type { Goal } from '../db/types'
import { addDays, type DateStr } from '../lib/date'
import { moveInOrder } from '../lib/settings'
import { saveAllocationSettings } from '../settings/actions'

export type GoalInput = Omit<Goal, 'id' | 'priority'>

/** 목표 저장. 새 목표는 우선순위 맨 아래 */
export async function saveGoal(input: GoalInput, id?: string): Promise<string> {
  return db.transaction('rw', db.goals, async () => {
    if (id) {
      const before = await db.goals.get(id)
      if (before) await db.goals.put({ ...before, ...input, id })
      return id
    }
    const last = await db.goals.orderBy('priority').last()
    const newId = crypto.randomUUID()
    await db.goals.add({ ...input, id: newId, priority: (last?.priority ?? 0) + 1 })
    return newId
  })
}

export async function deleteGoal(id: string): Promise<void> {
  await db.goals.delete(id)
}

/** 우선순위 한 칸 옮기기 (1, 2, 3 … 으로 다시 매긴다) */
export async function moveGoal(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.goals, async () => {
    const ids = moveInOrder((await db.goals.orderBy('priority').toArray()).map((g) => g.id), id, dir)
    await Promise.all(ids.map((gid, i) => db.goals.update(gid, { priority: i + 1 })))
  })
}

/** 대출 통장마다 부채 목표 하나 (SPEC: 통장을 만들면 부채 목표가 함께 생김). 통장이 없어진 부채 목표는 지운다. */
export async function ensureDebtGoals(): Promise<void> {
  await db.transaction('rw', [db.goals, db.accounts, db.loans], async () => {
    const goals = await db.goals.orderBy('priority').toArray()
    const debts = (await db.accounts.toArray()).filter((a) => a.subtype === 'debt' && a.status === 'active')
    const orphan = goals.filter((g) => g.type === 'debt' && !debts.some((a) => a.id === g.accountId))
    if (orphan.length) await db.goals.bulkDelete(orphan.map((g) => g.id))
    let priority = goals.at(-1)?.priority ?? 0
    for (const a of debts) {
      if (goals.some((g) => g.type === 'debt' && g.accountId === a.id)) continue
      const loan = await db.loans.get(a.id)
      await db.goals.add({ id: crypto.randomUUID(), name: a.name, priority: ++priority, type: 'debt', targetAmount: loan?.startPrincipal ?? 0, accountId: a.id })
    }
  })
}

/** [적용]: 연결 통장의 배분액을 newAmount로, 차액은 생활비 통장에서. 다음 주기(월급)부터 적용 */
export async function applyGoalAmount(accountId: string, newAmount: number, today: DateStr): Promise<string | null> {
  const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1)
  const rule = await db.allocationRules.orderBy('effectiveFrom').last()
  const profile = await db.salaryProfile.get('me')
  const living = (await db.accounts.toArray()).find((a) => a.subtype === 'living')
  if (!current || !rule || !profile || !living) return '아직 분배 설정이 없어요.'
  const amounts = Object.fromEntries(rule.items.map((i) => [i.accountId, i.amount]))
  const diff = newAmount - (amounts[accountId] ?? 0)
  amounts[accountId] = newAmount
  amounts[living.id] = (amounts[living.id] ?? 0) - diff
  if (amounts[living.id] < 0) return '생활비 통장에서 뺄 돈이 모자라요. 분배 설정에서 직접 조정해 주세요.'
  const netPay = profile.history.filter((h) => h.effectiveFrom <= addDays(current.endDate, 1)).at(-1)?.netPay ?? profile.history.at(-1)!.netPay
  return saveAllocationSettings(current, 'next', netPay, amounts)
}

/**
 * 만기 후 옮기기: 받은 금액과 앱 잔액의 차이(이자)를 기록하고, 받을 통장들로 나눠 옮긴 뒤 원래 통장은 '만기 완료'.
 * 연결된 목표는 goalTo 통장으로 옮기거나(null이면) 지운다. 매달 넣던 배분액은 다음 주기부터 생활비로 돌린다.
 */
export async function moveMatured(
  accountId: string,
  received: number,
  splits: Record<string, number>,
  goalTo: string | null,
  date: DateStr,
): Promise<string | null> {
  const problem = await db.transaction('rw', [db.accounts, db.transfers, db.goals, db.distributions], async () => {
    const a = await db.accounts.get(accountId)
    if (!a || a.status !== 'active') return '통장을 찾을 수 없어요.'
    if (received !== a.balance) {
      await db.transfers.add({ id: crypto.randomUUID(), kind: 'adjust', fromAccountId: null, toAccountId: a.id, amount: received - a.balance, date, memo: '만기 수령액' })
    }
    const groupId = crypto.randomUUID()
    for (const [toId, amount] of Object.entries(splits)) {
      if (amount <= 0) continue
      const to = await db.accounts.get(toId)
      if (!to) return '받을 통장을 찾을 수 없어요.'
      await db.accounts.update(to.id, { balance: to.balance + amount })
      await db.transfers.add({ id: crypto.randomUUID(), kind: 'maturity', fromAccountId: a.id, toAccountId: to.id, amount, date, groupId })
    }
    await db.accounts.update(a.id, { balance: 0, status: 'matured' })
    // 아직 체크하지 않은 이번 주기 이체는 생활비 통장 몫으로 돌린다(생활비 이체도 아직 안 했을 때만)
    const living = (await db.accounts.toArray()).find((x) => x.subtype === 'living')
    for (const dist of await db.distributions.where('accountId').equals(a.id).filter((x) => !x.checked).toArray()) {
      const livingDist = living && (await db.distributions.where('cycleId').equals(dist.cycleId).filter((x) => x.accountId === living.id && !x.checked).first())
      if (!livingDist) continue
      await db.distributions.update(livingDist.id, { amount: livingDist.amount + dist.amount })
      await db.distributions.delete(dist.id)
    }
    const linked = await db.goals.filter((g) => g.accountId === a.id).toArray()
    if (goalTo) await Promise.all(linked.map((g) => db.goals.update(g.id, { accountId: goalTo })))
    else await db.goals.bulkDelete(linked.map((g) => g.id))
    return null
  })
  if (problem) return problem
  const rule = await db.allocationRules.orderBy('effectiveFrom').last()
  if ((rule?.items.find((i) => i.accountId === accountId)?.amount ?? 0) > 0) {
    const moved = await applyGoalAmount(accountId, 0, date)
    if (moved) return `옮기기는 끝났어요. 다만 매달 넣던 금액을 생활비로 돌리지 못했어요: ${moved}`
  }
  return null
}
