// 이번 주기 월급이 바뀌었을 때 [차액만 처리]: 늘어난 돈을 어디에 넣고, 줄어든 돈을 어디서 뺄지

import type { AccountSubtype } from './allocation'
import { formatWon } from './money'

export interface CycleItem {
  accountId: string
  subtype: AccountSubtype
  name: string
  amount: number
}

/** 줄일 수 있는 최대 금액: 고정비 통장은 못 줄이고, 대출은 월 최소 상환액까지만 */
export function reducibleAmount(item: CycleItem, loanMinimums: Record<string, number>): number {
  if (item.subtype === 'fixed') return 0
  if (item.subtype === 'debt') return Math.max(0, item.amount - (loanMinimums[item.accountId] ?? 0))
  return item.amount
}

/**
 * 기본 조정안.
 * 늘어나면 전부 생활비 통장에, 줄어들면 목록 아래쪽 통장부터 줄일 수 있는 만큼 뺀다(생활비는 맨 마지막).
 */
export function defaultAdjustments(items: CycleItem[], diff: number, loanMinimums: Record<string, number>): Record<string, number> {
  const result: Record<string, number> = {}
  if (diff > 0) {
    const living = items.find((i) => i.subtype === 'living')
    if (living) result[living.accountId] = diff
    return result
  }
  let left = -diff
  for (const item of [...items].reverse()) {
    if (left <= 0) break
    const take = Math.min(left, reducibleAmount(item, loanMinimums))
    if (take > 0) {
      result[item.accountId] = take
      left -= take
    }
  }
  return result
}

/** 조정안 검사: 합계가 차액과 같아야 하고, 줄일 때는 통장별 한도를 넘으면 안 된다 */
export function checkAdjustments(
  items: CycleItem[],
  diff: number,
  adjustments: Record<string, number>,
  loanMinimums: Record<string, number>,
): string[] {
  const issues: string[] = []
  const total = Object.values(adjustments).reduce((s, v) => s + v, 0)
  const need = Math.abs(diff)
  if (total !== need) {
    issues.push(total < need ? `아직 ${formatWon(need - total)}을 더 정해 주세요.` : `${formatWon(total - need)}만큼 많아요. 조금 줄여 주세요.`)
  }
  if (diff < 0) {
    for (const item of items) {
      const take = adjustments[item.accountId] ?? 0
      const max = reducibleAmount(item, loanMinimums)
      if (take > max) {
        issues.push(
          item.subtype === 'fixed'
            ? `${item.name}은 줄일 수 없어요.`
            : item.subtype === 'debt'
              ? `${item.name}은 월 상환액 아래로 줄일 수 없어요. (최대 ${formatWon(max)})`
              : `${item.name}에서는 최대 ${formatWon(max)}까지 뺄 수 있어요.`,
        )
      }
    }
  }
  return issues
}

/** 조정안을 반영한 새 금액 */
export function applyAdjustments(items: CycleItem[], diff: number, adjustments: Record<string, number>): CycleItem[] {
  const sign = diff > 0 ? 1 : -1
  return items.map((i) => ({ ...i, amount: i.amount + sign * (adjustments[i.accountId] ?? 0) }))
}
