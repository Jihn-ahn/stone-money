// 급여 주기: 월급일부터 다음 월급일 전날까지.
// 지나간 주기는 DB(payCycles)에 시작일·종료일로 저장되고, 여기 함수들은 '다음' 주기를 계산한다.

import { addDays, addMonths, dayOfWeek, daysInMonth, diffDays, makeDate, parseDate, type DateStr } from './date'

export interface PaydayRule {
  /** 월급일 1~31 */
  payday: number
  /** 월급일이 주말이면 직전 금요일로 */
  weekendAdjust: boolean
}

export interface Cycle {
  start: DateStr
  end: DateStr
}

/** 그 달의 실제 월급일 (말일·주말 보정 적용) */
export function paydayIn(year: number, month: number, rule: PaydayRule): DateStr {
  const day = Math.min(rule.payday, daysInMonth(year, month))
  const date = makeDate(year, month, day)
  if (!rule.weekendAdjust) return date
  const w = dayOfWeek(date)
  if (w === 6) return addDays(date, -1) // 토 → 금
  if (w === 0) return addDays(date, -2) // 일 → 금
  return date
}

/** 기준일 앞뒤 달의 월급일 후보 (주말 보정으로 달이 바뀌는 경우까지 포함) */
function candidatesAround(date: DateStr, rule: PaydayRule): DateStr[] {
  const { year, month } = parseDate(date)
  const list: DateStr[] = []
  for (let delta = -2; delta <= 2; delta++) {
    const m = addMonths(year, month, delta)
    list.push(paydayIn(m.year, m.month, rule))
  }
  return list.sort()
}

/** date보다 뒤에 오는 첫 월급일 */
export function nextPaydayAfter(date: DateStr, rule: PaydayRule): DateStr {
  return candidatesAround(date, rule).find((c) => c > date)!
}

/** date가 속한 주기 (저장된 주기가 없을 때, 예: 처음 시작할 때) */
export function cycleContaining(date: DateStr, rule: PaydayRule): Cycle {
  const candidates = candidatesAround(date, rule)
  const start = candidates.filter((c) => c <= date).at(-1)!
  return { start, end: addDays(nextPaydayAfter(date, rule), -1) }
}

/** 이전 주기가 끝난 다음 날부터 시작하는 주기 */
export function cycleStartingOn(start: DateStr, rule: PaydayRule): Cycle {
  return { start, end: addDays(nextPaydayAfter(start, rule), -1) }
}

/** 주기 일수 */
export function cycleLength(cycle: Cycle): number {
  return diffDays(cycle.end, cycle.start) + 1
}

/** 오늘 포함, 주기 마지막 날까지 남은 일수 */
export function daysLeftInCycle(today: DateStr, cycle: Cycle): number {
  return diffDays(cycle.end, today) + 1
}

/**
 * 월급일 변경 미리보기.
 * 현재 주기는 새 월급일 전날에 끝난다. 새 월급일은 오늘 또는 그 이후의 첫 새 월급일이다.
 */
export function previewPaydayChange(current: Cycle, today: DateStr, newRule: PaydayRule) {
  const from = today > current.start ? addDays(today, -1) : current.start
  const nextStart = nextPaydayAfter(from, newRule)
  const changed: Cycle = { start: current.start, end: addDays(nextStart, -1) }
  return {
    cycle: changed,
    nextStart,
    oldLength: cycleLength(current),
    newLength: cycleLength(changed),
    /** 양수면 길어지고, 음수면 짧아진다 */
    deltaDays: cycleLength(changed) - cycleLength(current),
  }
}
