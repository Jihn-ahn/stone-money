// 주기 마감: 끝난 주기에 생활비·자유 통장에 남은 돈

import type { DateStr } from './date'
import type { TransferKind } from './ledger'

export interface DatedSources {
  distributions: { cycleId: DateStr; accountId: string; amount: number; checked: boolean; preApplied?: boolean }[]
  transactions: { accountId: string; amount: number; date: DateStr }[]
  transfers: { kind: TransferKind; fromAccountId: string | null; toAccountId: string | null; amount: number; date: DateStr }[]
  extraIncomes: { date: DateStr; splits: { accountId: string; amount: number }[] }[]
}

/**
 * 주기가 끝난 날 기준 통장 잔액: 그 주기까지의 분배와 그날까지의 기록만 센다.
 * 다음 주기에 이미 넣거나 쓴 돈은 빼고 계산한다.
 */
export function balanceAtCycleEnd(
  account: { id: string; openingBalance: number },
  cycle: { start: DateStr; end: DateStr },
  s: DatedSources,
): number {
  const id = account.id
  let b = account.openingBalance
  for (const d of s.distributions) if (d.accountId === id && d.cycleId <= cycle.start && d.checked && !d.preApplied) b += d.amount
  for (const e of s.extraIncomes) if (e.date <= cycle.end) for (const sp of e.splits) if (sp.accountId === id) b += sp.amount
  for (const t of s.transfers) {
    if (t.date > cycle.end) continue
    if (t.toAccountId === id) b += t.amount
    if (t.fromAccountId === id) b -= t.amount
  }
  for (const t of s.transactions) if (t.accountId === id && t.date <= cycle.end) b -= t.amount
  return b
}

/** 마감 때 옮길 수 있는 남은 돈: 주기 끝 잔액과 지금 잔액 중 작은 쪽 (마이너스 방지) */
export function closableLeftover(balanceAtEnd: number, currentBalance: number): number {
  return Math.max(0, Math.min(balanceAtEnd, currentBalance))
}
