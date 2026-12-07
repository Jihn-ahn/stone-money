// 가계부·통장: 지출 저장·수정·삭제, 비상금 쓰기, 실제 잔액 맞추기, 대출 추가 상환. 통장 잔액을 함께 바꾼다.

import { db } from '../db/db'
import type { Transaction } from '../db/types'
import type { DateStr } from '../lib/date'
import { expenseShortfall } from '../lib/expense'
import { extraRepaymentOptions } from '../lib/loan'
import { formatWon } from '../lib/money'
import { applyGoalAmount } from '../goals/actions'

export type ExpenseInput = Omit<Transaction, 'id'>

/** 저장하면 null, 잔액이 모자라면 부족한 금액(원)을 돌려준다 */
export async function saveExpense(input: ExpenseInput, editingId?: string): Promise<number | null> {
  return db.transaction('rw', [db.transactions, db.accounts], async () => {
    const before = editingId ? await db.transactions.get(editingId) : undefined
    const accounts = await db.accounts.toArray()
    const balances = Object.fromEntries(accounts.map((a) => [a.id, a.balance]))
    const short = expenseShortfall(balances, before ?? null, input)
    if (short > 0) return short

    if (before) await db.accounts.update(before.accountId, { balance: balances[before.accountId] + before.amount })
    const target = await db.accounts.get(input.accountId)
    if (!target) return null
    await db.accounts.update(target.id, { balance: target.balance - input.amount })
    await db.transactions.put({ ...input, id: editingId ?? crypto.randomUUID() })
    return null
  })
}

/** 지출 삭제: 통장 잔액을 되돌린다 */
export async function deleteExpense(id: string): Promise<void> {
  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    const t = await db.transactions.get(id)
    if (!t) return
    const account = await db.accounts.get(t.accountId)
    if (account) await db.accounts.update(account.id, { balance: account.balance + t.amount })
    await db.transactions.delete(id)
  })
}

/** 고정비 납부 체크: 고정비 통장 잔액에서 뺀다. 잔액이 모자라면 부족한 금액(원)을 돌려준다 */
export async function payFixed(paymentId: string, amount: number, date: DateStr): Promise<number | null> {
  return db.transaction('rw', [db.fixedPayments, db.fixedExpenses, db.accounts], async () => {
    const p = await db.fixedPayments.get(paymentId)
    const account = (await db.accounts.toArray()).find((a) => a.subtype === 'fixed')
    if (!p || p.paid || !account) return null
    if (amount > account.balance) return amount - account.balance
    await db.accounts.update(account.id, { balance: account.balance - amount })
    await db.fixedPayments.update(p.id, { paid: true, paidAmount: amount, paidDate: date })
    const e = await db.fixedExpenses.get(p.fixedExpenseId)
    if (e?.kind === 'annual') await db.fixedExpenses.update(e.id, { lastPaidCycleId: p.cycleId })
    return null
  })
}

/** 납부 체크 취소: 잔액을 되돌린다 */
export async function unpayFixed(paymentId: string): Promise<void> {
  await db.transaction('rw', [db.fixedPayments, db.fixedExpenses, db.accounts], async () => {
    const p = await db.fixedPayments.get(paymentId)
    const account = (await db.accounts.toArray()).find((a) => a.subtype === 'fixed')
    if (!p || !p.paid || !account) return
    await db.accounts.update(account.id, { balance: account.balance + p.paidAmount })
    await db.fixedPayments.update(p.id, { paid: false, paidAmount: 0, paidDate: undefined })
    const e = await db.fixedExpenses.get(p.fixedExpenseId)
    if (e?.kind === 'annual') {
      const others = await db.fixedPayments.where('fixedExpenseId').equals(e.id).filter((x) => x.paid && x.id !== p.id).toArray()
      const lastPaid = others.map((x) => x.cycleId).sort().at(-1)
      await db.fixedExpenses.update(e.id, { lastPaidCycleId: lastPaid })
    }
  })
}

/** [실제 잔액 맞추기]: 은행 앱의 잔액으로 바꾸고 차이를 기록한다 (결정 14) */
export async function setActualBalance(accountId: string, actual: number, date: DateStr): Promise<void> {
  await db.transaction('rw', [db.accounts, db.transfers], async () => {
    const a = await db.accounts.get(accountId)
    if (!a || actual === a.balance) return
    await db.transfers.add({ id: crypto.randomUUID(), kind: 'adjust', fromAccountId: null, toAccountId: a.id, amount: actual - a.balance, date })
    await db.accounts.update(a.id, { balance: actual })
  })
}

/** 비상금 쓰기(간단 버전): 비상금 통장에서 입출금 통장으로 옮긴다 */
export async function withdrawEmergency(fromId: string, toId: string, amount: number, date: DateStr, memo?: string): Promise<string | null> {
  return db.transaction('rw', [db.accounts, db.transfers], async () => {
    const from = await db.accounts.get(fromId)
    const to = await db.accounts.get(toId)
    if (!from || !to) return '통장을 찾을 수 없어요.'
    if (amount <= 0) return '금액을 입력해 주세요.'
    if (amount > from.balance) return `비상금이 ${formatWon(amount - from.balance)} 부족해요.`
    await db.accounts.update(from.id, { balance: from.balance - amount })
    await db.accounts.update(to.id, { balance: to.balance + amount })
    await db.transfers.add({ id: crypto.randomUUID(), kind: 'emergency', fromAccountId: from.id, toAccountId: to.id, amount, date, memo: memo || undefined })
    return null
  })
}

/** 대출 [실제 잔액 맞추기]: 은행 앱의 남은 원금으로 바꾸고 차이를 기록한다 */
export async function setActualPrincipal(accountId: string, actual: number, date: DateStr): Promise<void> {
  await db.transaction('rw', [db.loans, db.transfers], async () => {
    const loan = await db.loans.get(accountId)
    if (!loan || actual === loan.principal) return
    await db.transfers.add({ id: crypto.randomUUID(), kind: 'adjust', fromAccountId: null, toAccountId: accountId, amount: actual - loan.principal, date })
    await db.loans.update(accountId, { principal: actual })
  })
}

/**
 * 대출 일시 추가 상환: 남은 원금에서 빼고 기록한다. fromId가 null이면 앱 밖의 돈(보너스 등).
 * [기간 단축]은 월 상환액 그대로, [월 상환액 감소]는 월 상환액을 낮추고 다음 주기부터 배분액도 그만큼 줄여 생활비로 돌린다.
 * 돌려주는 값: 문제 메시지 또는 null
 */
export async function repayExtra(
  loanId: string,
  fromId: string | null,
  amount: number,
  option: 'shortenTerm' | 'lowerPayment',
  date: DateStr,
): Promise<string | null> {
  const loan = await db.loans.get(loanId)
  if (!loan) return '대출을 찾을 수 없어요.'
  if (amount <= 0) return '금액을 입력해 주세요.'
  if (amount > loan.principal) return `남은 원금(${formatWon(loan.principal)})보다 많이 갚을 수 없어요.`
  const opts = extraRepaymentOptions(loan.principal, loan.rate, loan.monthlyPayment, amount)
  const chosen = opts?.[option]
  const problem = await db.transaction('rw', [db.accounts, db.loans, db.transfers], async () => {
    if (fromId) {
      const from = await db.accounts.get(fromId)
      if (!from) return '통장을 찾을 수 없어요.'
      if (amount > from.balance) return `${from.name} 잔액이 ${formatWon(amount - from.balance)} 부족해요.`
      await db.accounts.update(from.id, { balance: from.balance - amount })
    }
    await db.transfers.add({ id: crypto.randomUUID(), kind: 'extraRepayment', fromAccountId: fromId, toAccountId: loanId, amount, date, option })
    const principal = loan.principal - amount
    await db.loans.update(loanId, {
      principal,
      totalPrincipalPaid: loan.totalPrincipalPaid + amount,
      monthlyPayment: option === 'lowerPayment' && chosen ? chosen.newPayment : loan.monthlyPayment,
      remainingMonths: chosen ? chosen.newMonths : loan.remainingMonths,
    })
    return null
  })
  if (problem || option !== 'lowerPayment' || !chosen || chosen.paymentDrop <= 0) return problem
  const rule = await db.allocationRules.orderBy('effectiveFrom').last()
  const now = rule?.items.find((i) => i.accountId === loanId)?.amount ?? loan.monthlyPayment
  const moved = await applyGoalAmount(loanId, Math.max(chosen.newPayment, now - chosen.paymentDrop), date)
  return moved ? `추가 상환은 기록했어요. 다만 분배 금액은 바꾸지 못했어요: ${moved}` : null
}
