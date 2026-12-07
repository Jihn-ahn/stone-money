// 목표 화면에 필요한 값을 한 번에 계산한다 (DB에서 읽은 값을 받아 순수 계산만)

import { addCycles, debtGoalNeed, depositReaches, fillGoals, goalMonths, interestModeOf, monthlyNeed, monthsToReach, priorityAllocation, solutions, type InterestMode, type PriorityResult } from './goal'
import type { DateStr } from './date'
import { percentOf } from './money'
import type { PaydayRule } from './payCycle'
import { loanProgress } from './savings'

export interface GoalRecord {
  id: string
  name: string
  priority: number
  type: 'saving' | 'emergency' | 'debt'
  targetAmount: number
  termMonths?: number
  targetDate?: DateStr
  rateOverride?: number
  accountId: string
}

export interface PlanInput {
  today: DateStr
  rule: PaydayRule
  goals: GoalRecord[]
  accounts: { id: string; name: string; subtype: string; balance: number; rate: number; maturityDate?: DateStr }[]
  loans: { accountId: string; startPrincipal: number; principal: number; rate: number; monthlyPayment: number }[]
  /** 통장 id → 지금 분배 규칙의 월 금액 */
  monthly: Record<string, number>
  netPay: number
  fixedTotal: number
  minLivingCost: number
}

export interface GoalView {
  goal: GoalRecord
  accountName: string
  months: number
  /** 기간을 다시 입력해야 함 (목표일이 지났거나 0) */
  needsTerm: boolean
  current: number
  target: number
  ratePct: number
  mode: InterestMode
  /** 월 필요액 (부채는 최소 상환액에 더할 추가분) */
  need: number
  needRatio: number
  progress: number
  /** 지금 배분액 기준 예상 달성까지 개월 수 (0 = 이미 달성, null = 계산 불가) */
  etaMonths: number | null
  etaDate: DateStr | null
  /** 예금 목표: 매달 넣지 않고 만기 금액으로 판단 */
  isDeposit: boolean
}

export interface PlanResult {
  views: GoalView[]
  priority: PriorityResult | null
  /** 달성 불가일 때 해결안 */
  fixes: string[]
  /** 다 못 받는 첫 목표 이름 */
  firstShortName: string | null
}

export function planGoals(i: PlanInput): PlanResult {
  const goals = [...i.goals].sort((a, b) => a.priority - b.priority)
  const accounts = new Map(i.accounts.map((a) => [a.id, a]))
  const loans = new Map(i.loans.map((l) => [l.accountId, l]))

  // 통장별로 우선순위 순서대로 잔액을 채운다
  const filledBy: Record<string, number> = {}
  const cumulativeBy: Record<string, number> = {}
  const byAccount = new Map<string, GoalRecord[]>()
  for (const g of goals) if (g.type !== 'debt') byAccount.set(g.accountId, [...(byAccount.get(g.accountId) ?? []), g])
  for (const [accountId, list] of byAccount) {
    const fill = fillGoals(accounts.get(accountId)?.balance ?? 0, list.map((g) => ({ id: g.id, target: g.targetAmount })))
    Object.assign(filledBy, fill.filled)
    let sum = 0
    for (const g of list) {
      sum += g.targetAmount
      cumulativeBy[g.id] = sum
    }
  }

  const views: GoalView[] = goals.map((g) => {
    const account = accounts.get(g.accountId)
    const months = goalMonths(g, i.today, i.rule)
    const base = { goal: g, accountName: account?.name ?? '(없는 통장)', months, needsTerm: (!!g.targetDate || !!g.termMonths || g.type !== 'debt') && months <= 0 }
    if (g.type === 'debt') {
      const loan = loans.get(g.accountId)
      const lp = loan ? loanProgress(loan, i.today) : null
      const need = loan ? debtGoalNeed(loan.principal, loan.rate, months, loan.monthlyPayment) : 0
      return {
        ...base,
        needsTerm: false,
        current: loan ? loan.startPrincipal - loan.principal : 0,
        target: loan?.startPrincipal ?? g.targetAmount,
        ratePct: loan?.rate ?? 0,
        mode: 'none',
        need,
        needRatio: percentOf(need, i.netPay),
        progress: lp?.progress ?? 0,
        etaMonths: lp?.payoffMonths ?? null,
        etaDate: lp?.payoffDate ?? null,
        isDeposit: false,
      }
    }
    const ratePct = g.rateOverride ?? account?.rate ?? 0
    const mode = interestModeOf(account?.subtype ?? '', ratePct)
    const current = filledBy[g.id] ?? 0
    const isDeposit = account?.subtype === 'deposit'
    const need = isDeposit || months <= 0 ? 0 : monthlyNeed(g.targetAmount, current, ratePct, months, mode)
    const eta = isDeposit
      ? depositReaches(current, ratePct, months, g.targetAmount)
        ? months
        : null
      : monthsToReach(account?.balance ?? 0, i.monthly[g.accountId] ?? 0, ratePct, mode, cumulativeBy[g.id] ?? g.targetAmount)
    return {
      ...base,
      current,
      target: g.targetAmount,
      ratePct,
      mode,
      need,
      needRatio: percentOf(need, i.netPay),
      progress: g.targetAmount > 0 ? Math.min(100, percentOf(current, g.targetAmount)) : 100,
      etaMonths: eta,
      etaDate: eta === null ? null : eta === 0 ? i.today : addCycles(i.today, eta, i.rule),
      isDeposit,
    }
  })

  const fixedAccount = i.accounts.find((a) => a.subtype === 'fixed')
  const livingAccount = i.accounts.find((a) => a.subtype === 'living')
  if (!fixedAccount || !livingAccount) return { views, priority: null, fixes: [], firstShortName: null }
  const priority = priorityAllocation({
    netPay: i.netPay,
    fixedAccountId: fixedAccount.id,
    livingAccountId: livingAccount.id,
    fixedTotal: i.fixedTotal,
    loanMinimums: Object.fromEntries(i.loans.map((l) => [l.accountId, l.monthlyPayment])),
    minLivingCost: i.minLivingCost,
    goals: views.filter((v) => !v.isDeposit && v.need > 0).map((v) => ({ id: v.goal.id, accountId: v.goal.accountId, need: v.need })),
  })
  const short = views.find((v) => v.goal.id === priority.firstShortId)
  const fixes =
    short && priority.shortfall > 0
      ? solutions(
          { name: short.goal.name, target: short.target, current: short.current, ratePct: short.ratePct, months: short.months, mode: short.mode },
          short.goal.type === 'debt' ? 0 : (priority.received[short.goal.id] ?? 0),
          priority.shortfall,
          i.minLivingCost,
        )
      : []
  return { views, priority, fixes, firstShortName: short?.goal.name ?? null }
}
