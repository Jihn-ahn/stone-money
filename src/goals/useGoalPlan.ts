// 목표 화면·홈에서 쓰는 목표 계산 (DB에서 읽어 planGoals로 계산)

import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { entryAt } from '../lib/cycles'
import type { DateStr } from '../lib/date'
import { planGoals, type PlanInput, type PlanResult } from '../lib/goalPlan'

export interface GoalContext {
  input: PlanInput
  plan: PlanResult
  currentCycle: { id: DateStr; endDate: DateStr } | null
  livingId: string | null
  /** 지금(가장 최근) 분배 규칙의 통장별 금액 */
  ruleAmounts: Record<string, number>
}

/** 읽는 중이면 undefined, 월급 정보가 없으면 null */
export function useGoalPlan(today: DateStr): GoalContext | null | undefined {
  return useLiveQuery(async () => {
    const profile = await db.salaryProfile.get('me')
    if (!profile) return null
    const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1) ?? null
    const latestRule = await db.allocationRules.orderBy('effectiveFrom').last()
    const ruleAmounts = Object.fromEntries((latestRule?.items ?? []).map((i) => [i.accountId, i.amount]))
    const payments = current ? await db.fixedPayments.where('cycleId').equals(current.id).toArray() : []
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active')
    const latest = profile.history.at(-1)!
    const input: PlanInput = {
      today,
      rule: { payday: latest.payday, weekendAdjust: latest.weekendAdjust },
      goals: await db.goals.orderBy('priority').toArray(),
      accounts,
      loans: await db.loans.toArray(),
      monthly: ruleAmounts,
      netPay: entryAt(profile.history, current?.id ?? today).netPay,
      fixedTotal: payments.reduce((s, p) => s + p.plannedAmount, 0),
      minLivingCost: profile.minLivingCost,
    }
    return {
      input,
      plan: planGoals(input),
      currentCycle: current ? { id: current.id, endDate: current.endDate } : null,
      livingId: accounts.find((a) => a.subtype === 'living')?.id ?? null,
      ruleAmounts,
    }
  }, [today])
}
