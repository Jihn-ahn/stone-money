// 가계부: 하루 사용 가능 금액, 잔액 부족 확인, 기록으로 잔액 다시 계산

import type { DateStr } from './date'
import type { AccountSubtype } from './allocation'
import { daysLeftInCycle, type Cycle } from './payCycle'

/** 하루 사용 가능 금액 = 잔액 ÷ 다음 월급일까지 남은 일수(오늘 포함), 원 단위 내림 */
export function dailyBudget(balance: number, today: DateStr, cycle: Cycle): number {
  if (balance <= 0) return 0
  return Math.floor(balance / Math.max(1, daysLeftInCycle(today, cycle)))
}

/** 지출하려는 금액이 잔액보다 크면 부족한 금액, 아니면 0 */
export function spendShortfall(balance: number, amount: number): number {
  return Math.max(0, amount - balance)
}

export type TransferKind = 'maturity' | 'emergency' | 'closing' | 'extraRepayment' | 'adjust'

export interface BalanceSources {
  /** preApplied: [이미 나눴어요]로 완료 처리한 항목은 잔액에 반영하지 않는다 */
  distributions: { accountId: string; amount: number; checked: boolean; preApplied?: boolean; principalPart?: number }[]
  transactions: { accountId: string; amount: number }[]
  /** adjust(잔액 맞추기)는 toAccountId에 차이 금액(음수 가능)을 기록한다 */
  transfers: { kind: TransferKind; fromAccountId: string | null; toAccountId: string | null; amount: number }[]
  /** 고정비 통장의 납부 기록 */
  fixedPayments: { paid: boolean; paidAmount: number }[]
  extraIncomes: { splits: { accountId: string; amount: number }[] }[]
}

/** 대출이 아닌 통장의 잔액을 기록으로 다시 계산한다 */
export function computeBalance(
  account: { id: string; subtype: AccountSubtype; openingBalance: number },
  s: BalanceSources,
): number {
  const id = account.id
  let balance = account.openingBalance
  for (const d of s.distributions) if (d.accountId === id && d.checked && !d.preApplied) balance += d.amount
  for (const e of s.extraIncomes) for (const sp of e.splits) if (sp.accountId === id) balance += sp.amount
  for (const t of s.transfers) {
    if (t.toAccountId === id) balance += t.amount
    if (t.fromAccountId === id) balance -= t.amount
  }
  for (const t of s.transactions) if (t.accountId === id) balance -= t.amount
  if (account.subtype === 'fixed') for (const p of s.fixedPayments) if (p.paid) balance -= p.paidAmount
  return balance
}

/** 대출 통장의 남은 원금을 기록으로 다시 계산한다 */
export function computeLoanPrincipal(loan: { accountId: string; startPrincipal: number }, s: BalanceSources): number {
  const id = loan.accountId
  let principal = loan.startPrincipal
  for (const d of s.distributions) if (d.accountId === id && d.checked && !d.preApplied) principal -= d.principalPart ?? 0
  for (const t of s.transfers) {
    if (t.toAccountId !== id) continue
    if (t.kind === 'extraRepayment') principal -= t.amount
    if (t.kind === 'adjust') principal += t.amount
  }
  return principal
}

/** 저장된 잔액이 기록으로 계산한 값과 같은지 */
export function isBalanceConsistent(stored: number, computed: number): boolean {
  return stored === computed
}
