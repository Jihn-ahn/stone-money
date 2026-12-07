// 수입 추가(일회성): 기록하고 통장별로 나눈 금액만큼 잔액을 늘린다. 지우면 되돌린다.

import { db } from '../db/db'
import type { ExtraIncome } from '../db/types'
import { splitProblem } from '../lib/income'

export async function addExtraIncome(input: Omit<ExtraIncome, 'id'>): Promise<string | null> {
  const problem = splitProblem(input.amount, Object.fromEntries(input.splits.map((s) => [s.accountId, s.amount])))
  if (problem) return problem
  await db.transaction('rw', [db.extraIncomes, db.accounts], async () => {
    const splits = input.splits.filter((s) => s.amount > 0)
    await db.extraIncomes.add({ ...input, splits, id: crypto.randomUUID() })
    for (const s of splits) {
      const a = await db.accounts.get(s.accountId)
      if (a) await db.accounts.update(a.id, { balance: a.balance + s.amount })
    }
  })
  return null
}

export async function deleteExtraIncome(id: string): Promise<void> {
  await db.transaction('rw', [db.extraIncomes, db.accounts], async () => {
    const e = await db.extraIncomes.get(id)
    if (!e) return
    for (const s of e.splits) {
      const a = await db.accounts.get(s.accountId)
      if (a) await db.accounts.update(a.id, { balance: a.balance - s.amount })
    }
    await db.extraIncomes.delete(id)
  })
}
