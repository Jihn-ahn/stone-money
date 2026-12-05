// 새 급여 주기와 그 주기의 분배 목록을 계획한다 (DB에 쓰지 않는 순수 함수).

import { addDays, type DateStr } from './date'
import { cycleContaining, cycleStartingOn, type Cycle } from './payCycle'

export interface SalaryEntry {
  effectiveFrom: DateStr
  netPay: number
  payday: number
  weekendAdjust: boolean
}

export interface RuleEntry {
  effectiveFrom: DateStr
  items: { accountId: string; amount: number }[]
}

export interface PlannedCycle {
  cycle: Cycle
  salary: number
  isFirst: boolean
  items: { accountId: string; amount: number }[]
}

/** 시작일 기준으로 적용 중인 항목 (적용 시작일이 그 날 이전인 것 중 가장 최근) */
export function entryAt<T extends { effectiveFrom: DateStr }>(entries: T[], date: DateStr): T {
  const sorted = [...entries].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  return sorted.filter((e) => e.effectiveFrom <= date).at(-1) ?? sorted[0]
}

/**
 * 오늘까지 필요한 주기를 만든다.
 * 저장된 주기가 없으면 오늘이 속한 주기 하나(첫 주기), 있으면 마지막 주기 다음부터 오늘이 속한 주기까지.
 */
export function planCycles(
  today: DateStr,
  lastCycle: Cycle | null,
  salaryHistory: SalaryEntry[],
  rules: RuleEntry[],
): PlannedCycle[] {
  const plan = (cycle: Cycle, isFirst: boolean): PlannedCycle => ({
    cycle,
    salary: entryAt(salaryHistory, cycle.start).netPay,
    isFirst,
    items: entryAt(rules, cycle.start).items.filter((i) => i.amount > 0),
  })

  if (!lastCycle) {
    const s = entryAt(salaryHistory, today)
    return [plan(cycleContaining(today, s), true)]
  }

  const result: PlannedCycle[] = []
  let prev = lastCycle
  while (prev.end < today) {
    const start = addDays(prev.end, 1)
    const next = cycleStartingOn(start, entryAt(salaryHistory, start))
    result.push(plan(next, false))
    prev = next
  }
  return result
}
