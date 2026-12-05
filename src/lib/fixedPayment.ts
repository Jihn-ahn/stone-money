// 고정비 통장: 주기별 납부 목록, 납부일·상태, 연간 지출 적립 현황, 고정비 합계 변화 반영

import { addDays, daysInMonth, diffDays, makeDate, parseDate, type DateStr } from './date'
import { annualAccrual, cycleMonth } from './fixedExpense'
import type { Cycle } from './payCycle'

export interface FixedExpenseLike {
  id: string
  kind: 'monthly' | 'annual' | 'lumpSum'
  amount: number
  active: boolean
  dueDay?: number
  dueMonth?: number
  lastPaidCycleId?: DateStr
}

export interface PaymentRow {
  cycleId: DateStr
  fixedExpenseId: string
  plannedAmount: number
}

/** 연간 지출: 마지막으로 낸 주기 다음부터 지금까지 적립한 금액 (until 주기 포함 여부 선택) */
export function accruedSince(rows: PaymentRow[], expense: FixedExpenseLike, until: DateStr, includeUntil: boolean): number {
  return rows
    .filter(
      (r) =>
        r.fixedExpenseId === expense.id &&
        (!expense.lastPaidCycleId || r.cycleId > expense.lastPaidCycleId) &&
        (includeUntil ? r.cycleId <= until : r.cycleId < until),
    )
    .reduce((s, r) => s + r.plannedAmount, 0)
}

/** 이 주기에 실제로 내는 항목인가 (연간 지출은 납부월 주기에만) */
export function isPayable(expense: FixedExpenseLike, cycle: Cycle): boolean {
  return expense.kind !== 'annual' || cycleMonth(cycle) === expense.dueMonth
}

/** 새 주기의 고정비 목록. 매달·합계는 그 금액, 연간은 이번 주기 적립액 (결정 1) */
export function planFixedPayments(expenses: FixedExpenseLike[], cycle: Cycle, history: PaymentRow[]): PaymentRow[] {
  return expenses
    .filter((e) => e.active)
    .map((e) => ({
      cycleId: cycle.start,
      fixedExpenseId: e.id,
      plannedAmount:
        e.kind === 'annual'
          ? annualAccrual({
              annualAmount: e.amount,
              accrued: accruedSince(history, e, cycle.start, false),
              currentMonth: cycleMonth(cycle),
              dueMonth: e.dueMonth ?? 1,
            })
          : e.amount,
    }))
}

/** 납부 체크할 때 기본 금액: 연간 지출은 연 금액, 나머지는 예정 금액 */
export function defaultPayAmount(expense: FixedExpenseLike, plannedAmount: number): number {
  return expense.kind === 'annual' ? expense.amount : plannedAmount
}

/** 매달 납부일이 이 주기 안에서 며칠인지 (없는 날짜면 그달 말일) */
export function dueDateInCycle(cycle: Cycle, dueDay: number): DateStr {
  const s = parseDate(cycle.start)
  const inMonth = (y: number, m: number) => makeDate(y, m, Math.min(dueDay, daysInMonth(y, m)))
  const first = inMonth(s.year, s.month)
  if (first >= cycle.start) return first
  const next = parseDate(addDays(makeDate(s.year, s.month, daysInMonth(s.year, s.month)), 1))
  return inMonth(next.year, next.month)
}

export type PayStatus = 'paid' | 'overdue' | 'today' | 'soon' | 'later'

/** 납부 상태: 지남 / 오늘 / 3일 안 / 나중 */
export function payStatus(paid: boolean, dueDate: DateStr | null, today: DateStr): PayStatus {
  if (paid) return 'paid'
  if (!dueDate) return 'later'
  const left = diffDays(dueDate, today)
  if (left < 0) return 'overdue'
  if (left === 0) return 'today'
  return left <= 3 ? 'soon' : 'later'
}

/**
 * 고정비 합계가 바뀌었을 때 고정비 통장과 생활비 통장 배분액 조정 (결정 1).
 * 차액은 생활비에서 빼거나 더한다. 생활비가 모자라면 생활비를 0원까지만 줄인다.
 */
export function adjustForFixedTotal(fixed: number, living: number, newFixedTotal: number): { fixed: number; living: number; delta: number } {
  const delta = Math.min(newFixedTotal - fixed, living)
  return { fixed: fixed + delta, living: living - delta, delta }
}

/** 이번 주기 납부 현황: 낸 항목 수, 전체 항목 수, 아직 낼 금액 */
export function paySummary(items: { paid: boolean; dueAmount: number }[]): { paidCount: number; total: number; unpaidAmount: number } {
  return {
    paidCount: items.filter((i) => i.paid).length,
    total: items.length,
    unpaidAmount: items.filter((i) => !i.paid).reduce((s, i) => s + i.dueAmount, 0),
  }
}
