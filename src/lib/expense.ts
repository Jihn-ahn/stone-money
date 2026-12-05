// 가계부 지출: 카테고리별 합계, 지출 저장·수정 때 잔액 부족 확인

export interface ExpenseLike {
  accountId: string
  categoryId: string
  amount: number
}

export interface CategoryTotal {
  categoryId: string
  total: number
  /** 전체 지출 중 비율(0~1) */
  ratio: number
}

/** 카테고리별 지출 합계, 큰 순서 */
export function categoryTotals(expenses: ExpenseLike[]): CategoryTotal[] {
  const sums = new Map<string, number>()
  for (const e of expenses) sums.set(e.categoryId, (sums.get(e.categoryId) ?? 0) + e.amount)
  const all = [...sums.values()].reduce((s, v) => s + v, 0)
  return [...sums.entries()]
    .map(([categoryId, total]) => ({ categoryId, total, ratio: all > 0 ? total / all : 0 }))
    .sort((a, b) => b.total - a.total)
}

/**
 * 지출을 새로 저장하거나 고칠 때 부족한 금액 (0이면 저장 가능).
 * 고칠 때는 원래 지출을 먼저 되돌린 잔액으로 계산한다.
 */
export function expenseShortfall(
  balances: Record<string, number>,
  before: { accountId: string; amount: number } | null,
  after: { accountId: string; amount: number },
): number {
  let available = balances[after.accountId] ?? 0
  if (before && before.accountId === after.accountId) available += before.amount
  return Math.max(0, after.amount - available)
}
