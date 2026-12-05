// 가계부: 지출 저장·수정·삭제, 비상금 쓰기. 통장 잔액을 함께 바꾼다.

import { db } from '../db/db'
import type { Transaction } from '../db/types'
import type { DateStr } from '../lib/date'
import { expenseShortfall } from '../lib/expense'
import { formatWon } from '../lib/money'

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
