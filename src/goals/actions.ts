// 목표: 저장·삭제·순서, 대출 목표 자동 생성, [적용](연결 통장 배분액을 월 필요액으로)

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
