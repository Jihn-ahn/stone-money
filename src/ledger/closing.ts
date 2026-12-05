// 주기 마감: 끝난 주기의 생활비·자유 통장 남은 돈을 다음 달로 넘기거나 저축형 통장으로 옮긴다.

import { db } from '../db/db'
import type { Account, PayCycle } from '../db/types'
import { balanceAtCycleEnd, closableLeftover } from '../lib/closing'
import type { DateStr } from '../lib/date'

export interface Leftover {
  account: Account
  amount: number
}

/** 아직 마감하지 않은 끝난 주기 중 가장 오래된 것 */
export async function nextCycleToClose(today: DateStr): Promise<PayCycle | undefined> {
  return (await db.payCycles.orderBy('id').toArray()).find((c) => !c.closed && c.endDate < today)
}

/** 마감할 주기의 통장별 남은 돈 (읽기만 한다) */
export async function leftoversOf(cycle: PayCycle): Promise<Leftover[]> {
  const accounts = (await db.accounts.orderBy('order').toArray()).filter(
    (a) => a.status === 'active' && (a.subtype === 'living' || a.subtype === 'free'),
  )
  const sources = {
    distributions: await db.distributions.toArray(),
    transactions: await db.transactions.toArray(),
    transfers: await db.transfers.toArray(),
    extraIncomes: await db.extraIncomes.toArray(),
  }
  return accounts.map((account) => ({
    account,
    amount: closableLeftover(balanceAtCycleEnd(account, { start: cycle.id, end: cycle.endDate }, sources), account.balance),
  }))
}

/** 저축형 통장 중 남은 돈을 받을 수 있는 통장 (대출·예금 제외) */
export function canReceiveLeftover(a: Account): boolean {
  return a.status === 'active' && a.kind === 'saving' && a.subtype !== 'debt' && a.subtype !== 'deposit'
}

/**
 * 마감 처리. toAccountId가 없으면 다음 달로 넘기기(돈은 그대로).
 * moves: 통장별로 옮길 금액. 기록 날짜는 그 주기의 마지막 날.
 */
export async function closeCycle(cycleId: DateStr, toAccountId: string | null, moves: Record<string, number>): Promise<string | null> {
  return db.transaction('rw', [db.payCycles, db.accounts, db.transfers], async () => {
    const cycle = await db.payCycles.get(cycleId)
    if (!cycle || cycle.closed) return null
    if (toAccountId) {
      const to = await db.accounts.get(toAccountId)
      if (!to) return '받을 통장을 찾을 수 없어요.'
      let received = 0
      for (const [accountId, amount] of Object.entries(moves)) {
        if (amount <= 0) continue
        const from = await db.accounts.get(accountId)
        if (!from || amount > from.balance) return `${from?.name ?? '통장'} 잔액보다 많이 옮길 수 없어요.`
        await db.accounts.update(from.id, { balance: from.balance - amount })
        await db.transfers.add({ id: crypto.randomUUID(), kind: 'closing', fromAccountId: from.id, toAccountId: to.id, amount, date: cycle.endDate })
        received += amount
      }
      await db.accounts.update(to.id, { balance: to.balance + received })
    }
    await db.payCycles.update(cycleId, {
      closed: true,
      closingAction: toAccountId ? { type: 'moveToSaving', toAccountId } : { type: 'carryOver' },
    })
    return null
  })
}

/** 설정에 기본 처리 방식이 있으면 묻지 않고 마감한다. 받을 통장이 없어졌으면 멈추고 묻는다. */
export async function autoCloseCycles(today: DateStr): Promise<void> {
  const settings = await db.settings.get('app')
  const rule = settings?.closingDefault
  if (!rule) return
  for (let cycle = await nextCycleToClose(today); cycle; cycle = await nextCycleToClose(today)) {
    if (rule === 'carryOver') {
      await closeCycle(cycle.id, null, {})
      continue
    }
    const to = await db.accounts.get(rule.toAccountId)
    if (!to || !canReceiveLeftover(to)) return
    const left = await leftoversOf(cycle)
    const problem = await closeCycle(cycle.id, to.id, Object.fromEntries(left.map((l) => [l.account.id, l.amount])))
    if (problem) return
  }
}
