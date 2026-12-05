// 설정 > 고정비·연간 지출 관리, 지출 카테고리 관리: 입력 검사와 이번 주기 반영 계획

import { formatWon } from './money'
import { planFixedPayments, type FixedExpenseLike, type PaymentRow } from './fixedPayment'
import type { Cycle } from './payCycle'

export interface FixedItemInput {
  kind: 'monthly' | 'annual' | 'lumpSum'
  name: string
  amount: number | null
  dueDay?: number | null
  dueMonth?: number | null
}

/** 고정비 항목 입력 검사 */
export function checkFixedItem(item: FixedItemInput): string[] {
  const issues: string[] = []
  if (!item.name.trim()) issues.push('항목명을 적어 주세요.')
  if (!item.amount || item.amount <= 0) issues.push('금액을 적어 주세요.')
  if (item.kind === 'monthly' && !(item.dueDay && item.dueDay >= 1 && item.dueDay <= 31)) issues.push('납부일을 1~31 사이로 적어 주세요.')
  if (item.kind === 'annual' && !(item.dueMonth && item.dueMonth >= 1 && item.dueMonth <= 12)) issues.push('납부월을 골라 주세요.')
  return issues
}

/** 고정비 합계가 월 실수령액보다 크면 안내 문구 (SPEC: 저장 불가) */
export function fixedOverPay(total: number, netPay: number): string | null {
  if (netPay > 0 && total > netPay) return `고정비 합계가 월 실수령액보다 ${formatWon(total - netPay)} 많아요. 금액을 다시 확인해 주세요.`
  return null
}

export interface CyclePayment extends PaymentRow {
  id: string
  paid: boolean
}

/**
 * 항목을 바꾼 뒤 이번 주기 납부 목록을 맞추는 계획.
 * 아직 안 낸 줄만 건드린다: 새 항목은 추가, 금액이 바뀐 항목은 수정, 없어진 항목은 삭제. 이미 낸 줄은 그대로.
 */
export function syncPlan(
  expenses: FixedExpenseLike[],
  cycle: Cycle,
  history: PaymentRow[],
  payments: CyclePayment[],
): { add: PaymentRow[]; update: { id: string; plannedAmount: number }[]; remove: string[] } {
  const planned = planFixedPayments(expenses, cycle, history)
  const mine = payments.filter((p) => p.cycleId === cycle.start)
  const add: PaymentRow[] = []
  const update: { id: string; plannedAmount: number }[] = []
  for (const row of planned) {
    const existing = mine.find((p) => p.fixedExpenseId === row.fixedExpenseId)
    if (!existing) add.push(row)
    else if (!existing.paid && existing.plannedAmount !== row.plannedAmount) update.push({ id: existing.id, plannedAmount: row.plannedAmount })
  }
  const keep = new Set(planned.map((r) => r.fixedExpenseId))
  const remove = mine.filter((p) => !p.paid && !keep.has(p.fixedExpenseId)).map((p) => p.id)
  return { add, update, remove }
}

/** 이번 주기 고정비 합계 (항목을 바꾼 뒤 기준) */
export function cycleFixedTotal(expenses: FixedExpenseLike[], cycle: Cycle, history: PaymentRow[]): number {
  return planFixedPayments(expenses, cycle, history).reduce((s, r) => s + r.plannedAmount, 0)
}

/** 카테고리 이름 검사: 비어 있거나 다른 카테고리와 같으면 안 된다 */
export function checkCategoryName(name: string, others: string[]): string | null {
  const n = name.trim()
  if (!n) return '이름을 적어 주세요.'
  if (others.some((o) => o.trim() === n)) return `'${n}' 카테고리가 이미 있어요.`
  return null
}

/** 카테고리를 지울 수 없는 이유 (없으면 null). '기타'는 지운 카테고리의 지출을 받는 곳이라 지울 수 없다. */
export function categoryDeleteBlock(category: { name: string; isFallback: boolean }): string | null {
  return category.isFallback ? `'${category.name}' 카테고리는 지운 카테고리의 지출이 옮겨 가는 곳이라 지울 수 없어요.` : null
}
