// 고정비 합계와 연간 지출 월 적립액 (결정 1: 매 주기 다시 계산)

import { addDays, parseDate } from './date'
import { ceilTo } from './money'
import { cycleLength, type Cycle } from './payCycle'

/** 주기를 대표하는 달: 주기 가운데 날짜가 속한 달 (예: 12/25~1/24 주기 → 1월) */
export function cycleMonth(cycle: Cycle): number {
  return parseDate(addDays(cycle.start, Math.floor(cycleLength(cycle) / 2))).month
}

/**
 * 납부월까지 적립할 주기 수. 납부월 주기도 포함한다.
 * 예: 12월에 시작, 3월 납부 → 12·1·2·3월 = 4번. 납부한 뒤에는 다음 납부월까지 12번.
 */
export function accrualMonths(currentMonth: number, dueMonth: number, alreadyPaid = false): number {
  if (currentMonth === dueMonth && alreadyPaid) return 12
  return ((dueMonth - currentMonth + 12) % 12) + 1
}

/** 이번 주기 적립액 = (연 금액 − 이미 적립한 금액) ÷ 남은 주기 수, 1,000원 단위 올림 */
export function annualAccrual(input: {
  annualAmount: number
  accrued: number
  currentMonth: number
  dueMonth: number
  alreadyPaid?: boolean
}): number {
  const left = Math.max(0, input.annualAmount - input.accrued)
  return ceilTo(left / accrualMonths(input.currentMonth, input.dueMonth, input.alreadyPaid), 1000)
}

/** 고정비 합계 = 매달 고정비 합계 + 연간 지출 적립액 합계 */
export function fixedTotal(monthlyAmounts: number[], annualAccruals: number[]): number {
  return [...monthlyAmounts, ...annualAccruals].reduce((sum, a) => sum + a, 0)
}
