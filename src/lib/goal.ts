// 목표: 월 필요액, 기간(주기 수), 통장 채우기 순서, 우선순위 배분, 달성 불가 해결안, 예상 달성 시점

import type { DateStr } from './date'
import { ceilTo, floorTo } from './money'
import { cycleContaining, nextPaydayAfter, type PaydayRule } from './payCycle'
import { amortizedPayment } from './loan'
import { compoundFuture, installmentMaturity, depositMaturity } from './savings'

/** 이자 방식: 적금·예금은 단리, 투자·비상금은 월복리, 이율 0이면 없음 */
export type InterestMode = 'simple' | 'compound' | 'none'

export function interestModeOf(subtype: string, ratePct: number): InterestMode {
  if (ratePct <= 0) return 'none'
  return subtype === 'installment' || subtype === 'deposit' ? 'simple' : 'compound'
}

/**
 * 월 필요액 (1,000원 단위 올림, SPEC 계산식). 0 이하이면 0 = "지금 모은 돈만으로 달성할 수 있어요".
 * G 목표, C 현재 모은 금액, n 개월, r 월이율
 */
export function monthlyNeed(target: number, current: number, ratePct: number, months: number, mode: InterestMode): number {
  if (months <= 0) return Math.max(0, target - current)
  const r = ratePct / 100 / 12
  let pmt: number
  if (mode === 'none' || r === 0) pmt = (target - current) / months
  else if (mode === 'simple') pmt = (target - current * (1 + r * months)) / (months + (r * months * (months + 1)) / 2)
  else {
    const g = Math.pow(1 + r, months)
    pmt = ((target - current * g) * r) / (g - 1)
  }
  return pmt <= 0 ? 0 : ceilTo(pmt, 1000)
}

/** 지금 금액 C에 매달 P를 넣으면 n개월 뒤 금액 (월 필요액 계산과 같은 가정) */
export function futureValue(current: number, monthly: number, ratePct: number, months: number, mode: InterestMode): number {
  if (mode === 'simple') return installmentMaturity(current, monthly, ratePct, months)
  if (mode === 'compound') return compoundFuture(current, monthly, ratePct, months)
  return current + monthly * months
}

/**
 * 목표일까지의 주기 수 = 오늘이 속한 주기부터 목표일이 속한 주기까지 (둘 다 포함).
 * 목표일이 지났으면 0 (기간을 다시 입력하게 안내).
 */
export function cyclesUntil(today: DateStr, targetDate: DateStr, rule: PaydayRule): number {
  if (targetDate < today) return 0
  let start = cycleContaining(today, rule).start
  let count = 0
  while (start <= targetDate && count < 1200) {
    count++
    start = nextPaydayAfter(start, rule)
  }
  return count
}

/** 목표의 기간(개월 = 주기 수). 개월 수를 직접 넣었으면 그 값 */
export function goalMonths(goal: { termMonths?: number; targetDate?: DateStr }, today: DateStr, rule: PaydayRule): number {
  if (goal.termMonths) return goal.termMonths
  if (goal.targetDate) return cyclesUntil(today, goal.targetDate, rule)
  return 0
}

export interface FillItem {
  id: string
  target: number
}

/**
 * 한 통장의 잔액을 우선순위 순서대로 목표에 채운다.
 * 결과: 목표별 채운 금액, 지금 채우는 중인 목표, 다음 차례 목표.
 */
export function fillGoals(balance: number, goals: FillItem[]): { filled: Record<string, number>; currentId: string | null; nextId: string | null } {
  let left = Math.max(0, balance)
  const filled: Record<string, number> = {}
  for (const g of goals) {
    const f = Math.min(left, g.target)
    filled[g.id] = f
    left -= f
  }
  const idx = goals.findIndex((g) => filled[g.id] < g.target)
  return { filled, currentId: idx >= 0 ? goals[idx].id : null, nextId: idx >= 0 ? (goals[idx + 1]?.id ?? null) : null }
}

export interface PriorityGoal {
  id: string
  accountId: string
  /** 월 필요액 (부채 목표는 최소 상환액을 넘는 추가분) */
  need: number
}

export interface PriorityInput {
  netPay: number
  fixedAccountId: string
  livingAccountId: string
  fixedTotal: number
  /** 대출 통장 id → 월 최소 상환액 (우선순위와 상관없이 먼저 확보) */
  loanMinimums: Record<string, number>
  minLivingCost: number
  /** 우선순위 순서대로 */
  goals: PriorityGoal[]
}

export interface PriorityResult {
  /** 통장 id → 이번 제안 금액 (합계 = 실수령액, 모자라면 그만큼 적게) */
  amounts: Record<string, number>
  /** 목표 id → 받은 금액 */
  received: Record<string, number>
  /** 저축 가능 금액 = 실수령액 − 고정비 − 부채 최소 상환액 − 최소 생활비 */
  savable: number
  /** 다 못 받은 첫 목표 (없으면 null) */
  firstShortId: string | null
  /** 모든 목표 월 필요액 합 − 저축 가능 금액 (0보다 크면 달성 불가) */
  shortfall: number
}

/** 우선순위 배분 규칙 (SPEC 3. 목표 설정) */
export function priorityAllocation(i: PriorityInput): PriorityResult {
  const amounts: Record<string, number> = {}
  const add = (id: string, v: number) => (amounts[id] = (amounts[id] ?? 0) + v)
  const loanTotal = Object.values(i.loanMinimums).reduce((s, v) => s + v, 0)
  add(i.fixedAccountId, i.fixedTotal)
  for (const [id, v] of Object.entries(i.loanMinimums)) if (v > 0) add(id, v)
  const savable = i.netPay - i.fixedTotal - loanTotal - i.minLivingCost
  add(i.livingAccountId, Math.max(0, Math.min(i.minLivingCost, i.netPay - i.fixedTotal - loanTotal)))

  let left = Math.max(0, savable)
  const received: Record<string, number> = {}
  let firstShortId: string | null = null
  for (const g of i.goals) {
    const got = Math.min(left, g.need)
    received[g.id] = got
    left -= got
    if (got > 0) add(g.accountId, got)
    if (got < g.need && !firstShortId) firstShortId = g.id
  }
  if (left > 0) add(i.livingAccountId, left)
  const needTotal = i.goals.reduce((s, g) => s + g.need, 0)
  return { amounts, received, savable, firstShortId, shortfall: Math.max(0, needTotal - Math.max(0, savable)) }
}

export interface GoalCalc {
  target: number
  current: number
  ratePct: number
  months: number
  mode: InterestMode
}

/**
 * 달성 불가 해결안 (받을 수 있는 금액 = got 기준, 구체적인 숫자로):
 * 기간을 늘리면 / 목표 금액을 낮추면 / 최소 생활비를 줄이면
 */
export function solutions(
  goal: GoalCalc & { name: string },
  got: number,
  shortfall: number,
  minLivingCost: number,
): string[] {
  const list: string[] = []
  if (got > 0) {
    for (let extra = 1; extra <= 600; extra++) {
      const need = monthlyNeed(goal.target, goal.current, goal.ratePct, goal.months + extra, goal.mode)
      if (need <= got) {
        list.push(`${goal.name} 목표 기간을 ${extra}개월 늘리면 월 ${need.toLocaleString('ko-KR')}원`)
        break
      }
    }
    // 목표 금액을 낮추면: got으로 n개월 모을 수 있는 금액 (만 원 단위 내림)
    const reachable = floorTo(futureValue(goal.current, got, goal.ratePct, goal.months, goal.mode), 10000)
    if (reachable > goal.current && reachable < goal.target) {
      list.push(`${goal.name} 목표 금액을 ${reachable.toLocaleString('ko-KR')}원으로 낮추면 월 ${monthlyNeed(reachable, goal.current, goal.ratePct, goal.months, goal.mode).toLocaleString('ko-KR')}원`)
    }
  }
  const cut = ceilTo(shortfall, 1000)
  if (cut > 0 && cut <= minLivingCost) list.push(`최소 생활비를 ${cut.toLocaleString('ko-KR')}원 줄이면 모두 달성 가능`)
  return list
}

/**
 * 예상 달성 시점(현재 배분액 기준): 통장 잔액이 이 목표까지의 목표 금액 합(앞 순위 포함)에 닿는 개월 수.
 * 이미 닿았으면 0, 600개월 안에 못 닿으면 null.
 */
export function monthsToReach(balance: number, monthly: number, ratePct: number, mode: InterestMode, cumulativeTarget: number): number | null {
  if (balance >= cumulativeTarget) return 0
  if (monthly <= 0 && (mode === 'none' || balance <= 0)) return null
  for (let n = 1; n <= 600; n++) if (futureValue(balance, monthly, ratePct, n, mode) >= cumulativeTarget) return n
  return null
}

/** 부채 목표 월 필요액: 기간 안에 다 갚는 원리금균등 상환액 − 이미 확보한 최소 상환액 (추가분만) */
export function debtGoalNeed(principal: number, ratePct: number, months: number, minimum: number): number {
  if (months <= 0 || principal <= 0) return 0
  return Math.max(0, ceilTo(amortizedPayment(principal, ratePct, months) - minimum, 1000))
}

/** 예금 목표: 매달 넣지 않으므로 만기에 받을 금액으로만 판단한다 */
export function depositReaches(current: number, ratePct: number, months: number, target: number): boolean {
  return depositMaturity(current, ratePct, months) >= target
}

/** n번째 다음 주기 시작일 (예상 달성 시점 표시용) */
export function addCycles(today: DateStr, n: number, rule: PaydayRule): DateStr {
  let start = cycleContaining(today, rule).start
  for (let i = 0; i < n; i++) start = nextPaydayAfter(start, rule)
  return start
}
