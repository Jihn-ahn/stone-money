// 수입 추가 나누기, 수입 변경 비율 조정, 비상금 다시 채우기 제안, 만기 옮기기 검증

import { ceilTo, floorTo } from './money'

/** 평소 월급 나누는 비율 그대로: 비율대로 원 단위 내림, 남는 원은 생활비 통장으로 */
export function splitByRatio(amount: number, items: { accountId: string; amount: number }[], livingId: string): Record<string, number> {
  const total = items.reduce((s, i) => s + i.amount, 0)
  const out: Record<string, number> = {}
  if (total <= 0) return { [livingId]: amount }
  for (const i of items) if (i.amount > 0) out[i.accountId] = Math.floor((amount * i.amount) / total)
  const used = Object.values(out).reduce((s, v) => s + v, 0)
  out[livingId] = (out[livingId] ?? 0) + (amount - used)
  return out
}

/** 목표 우선순위대로: 각 목표의 남은 금액만큼 차례로 채우고, 남는 돈은 생활비로 */
export function splitByGoals(amount: number, goals: { accountId: string; remaining: number }[], livingId: string): Record<string, number> {
  const out: Record<string, number> = {}
  let left = amount
  for (const g of goals) {
    const give = Math.min(left, Math.max(0, g.remaining))
    if (give > 0) out[g.accountId] = (out[g.accountId] ?? 0) + give
    left -= give
  }
  if (left > 0) out[livingId] = (out[livingId] ?? 0) + left
  return out
}

/**
 * 수입 변경 [지금 비율 그대로 늘리기/줄이기]: 고정비 통장은 그대로, 대출은 최소 상환액 이상,
 * 나머지는 비율대로(1,000원 단위 내림), 남는 돈은 생활비로.
 */
export function scaleAllocation(
  items: { accountId: string; subtype: string; amount: number }[],
  oldNetPay: number,
  newNetPay: number,
  loanMinimums: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {}
  const living = items.find((i) => i.subtype === 'living')
  const factor = oldNetPay > 0 ? newNetPay / oldNetPay : 1
  for (const i of items) {
    if (i.subtype === 'fixed') out[i.accountId] = i.amount
    else if (i.subtype === 'living') continue
    else out[i.accountId] = Math.max(loanMinimums[i.accountId] ?? 0, floorTo(i.amount * factor, 1000))
  }
  const used = Object.values(out).reduce((s, v) => s + v, 0)
  if (living) out[living.accountId] = newNetPay - used
  return out
}

/** 비상금 다시 채우기 제안: 지금 비상금 배분액이 있으면 그 금액으로 몇 개월, 없으면 6개월에 나눠서 */
export function refillPlan(used: number, monthly: number): { perMonth: number; months: number } {
  if (used <= 0) return { perMonth: 0, months: 0 }
  if (monthly > 0) return { perMonth: monthly, months: Math.ceil(used / monthly) }
  return { perMonth: ceilTo(used / 6, 1000), months: 6 }
}

/** 나눠 옮기기 합계 검증: 합계가 total과 같아야 한다 */
export function splitProblem(total: number, splits: Record<string, number | null>): string | null {
  const sum = Object.values(splits).reduce<number>((s, v) => s + (v ?? 0), 0)
  if (sum === total) return null
  return sum < total ? `${(total - sum).toLocaleString('ko-KR')}원이 남았어요. 다 나눠 주세요.` : `${(sum - total).toLocaleString('ko-KR')}원 초과했어요.`
}
