// 분배 설정 검증, 남은 돈 넣기, 프리셋 금액 계산

import { floorTo } from './money'

export type AccountSubtype =
  | 'living'
  | 'fixed'
  | 'free'
  | 'installment'
  | 'deposit'
  | 'invest'
  | 'emergency'
  | 'debt'

export interface AllocationItem {
  accountId: string
  subtype: AccountSubtype
  amount: number
}

export type AllocationError =
  | { type: 'invalidAmount'; accountId: string }
  | { type: 'fixedTooLow'; accountId: string; shortBy: number }
  | { type: 'loanTooLow'; accountId: string; shortBy: number }

export type AllocationWarning = { type: 'livingBelowMinimum'; accountId: string; shortBy: number }

export interface AllocationInput {
  netPay: number
  items: AllocationItem[]
  /** 고정비 합계 (매달 고정비 + 연간 지출 적립액) */
  fixedTotal: number
  /** 대출 통장 id → 월 최소 상환액 */
  loanMinimums: Record<string, number>
  minLivingCost: number
}

export interface AllocationResult {
  assigned: number
  /** 양수면 "N원 남았어요", 음수면 "N원 초과했어요" */
  remaining: number
  errors: AllocationError[]
  warnings: AllocationWarning[]
  /** 합계가 실수령액과 정확히 같고 오류가 없을 때만 저장 가능 */
  canSave: boolean
}

export function validateAllocation(input: AllocationInput): AllocationResult {
  const errors: AllocationError[] = []
  const warnings: AllocationWarning[] = []
  let assigned = 0

  for (const item of input.items) {
    if (!Number.isInteger(item.amount) || item.amount < 0) {
      errors.push({ type: 'invalidAmount', accountId: item.accountId })
      continue
    }
    assigned += item.amount

    if (item.subtype === 'fixed' && item.amount < input.fixedTotal) {
      errors.push({ type: 'fixedTooLow', accountId: item.accountId, shortBy: input.fixedTotal - item.amount })
    }
    const loanMin = input.loanMinimums[item.accountId]
    if (item.subtype === 'debt' && loanMin !== undefined && item.amount < loanMin) {
      errors.push({ type: 'loanTooLow', accountId: item.accountId, shortBy: loanMin - item.amount })
    }
    if (item.subtype === 'living' && item.amount < input.minLivingCost) {
      warnings.push({ type: 'livingBelowMinimum', accountId: item.accountId, shortBy: input.minLivingCost - item.amount })
    }
  }

  const remaining = input.netPay - assigned
  return { assigned, remaining, errors, warnings, canSave: remaining === 0 && errors.length === 0 }
}

/** [남은 돈 생활비에 넣기]: 남은 금액이 있을 때만 생활비 통장에 더한다 */
export function fillRemainderToLiving(items: AllocationItem[], netPay: number): AllocationItem[] {
  const remaining = netPay - items.reduce((sum, i) => sum + i.amount, 0)
  if (remaining <= 0) return items
  return items.map((i) => (i.subtype === 'living' ? { ...i, amount: i.amount + remaining } : i))
}

// ── 프리셋 ──────────────────────────────────────────────

export type PresetId = 'starter' | 'aggressive' | 'stable' | 'custom'
export type PresetRole = 'living' | 'installment' | 'invest' | 'emergency' | 'free'

/** 비율(%) — 실수령액에서 고정비 합계와 대출 최소 상환액을 뺀 나머지에 적용한다 */
export const PRESET_RATIOS: Record<PresetId, Record<PresetRole, number>> = {
  starter: { living: 50, installment: 25, invest: 0, emergency: 15, free: 10 },
  aggressive: { living: 35, installment: 35, invest: 15, emergency: 10, free: 5 },
  stable: { living: 45, installment: 15, invest: 0, emergency: 30, free: 10 },
  custom: { living: 100, installment: 0, invest: 0, emergency: 0, free: 0 },
}

export type PresetResult =
  | { ok: true; base: number; amounts: Record<PresetRole, number> }
  | { ok: false; shortBy: number }

export function presetAmounts(
  id: PresetId,
  input: { netPay: number; fixedTotal: number; loanMinimumTotal: number },
): PresetResult {
  const base = input.netPay - input.fixedTotal - input.loanMinimumTotal
  if (base < 0) return { ok: false, shortBy: -base }

  const ratios = PRESET_RATIOS[id]
  const amounts = {} as Record<PresetRole, number>
  let used = 0
  for (const role of Object.keys(ratios) as PresetRole[]) {
    amounts[role] = floorTo((base * ratios[role]) / 100, 1000)
    used += amounts[role]
  }
  amounts.living += base - used // 1,000원 단위로 내리고 남은 돈은 생활비로
  return { ok: true, base, amounts }
}
