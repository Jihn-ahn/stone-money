import { describe, expect, it } from 'vitest'
import { fillRemainderToLiving, presetAmounts, validateAllocation, type AllocationItem } from './allocation'

const items: AllocationItem[] = [
  { accountId: 'living', subtype: 'living', amount: 1_000_000 },
  { accountId: 'fixed', subtype: 'fixed', amount: 700_000 },
  { accountId: 'loan', subtype: 'debt', amount: 200_000 },
  { accountId: 'saving', subtype: 'installment', amount: 600_000 },
]
const base = { netPay: 2_500_000, fixedTotal: 700_000, loanMinimums: { loan: 200_000 }, minLivingCost: 900_000 }

describe('분배 검증', () => {
  it('합계가 실수령액과 같고 규칙을 지키면 저장할 수 있다', () => {
    const r = validateAllocation({ ...base, items })
    expect(r.assigned).toBe(2_500_000)
    expect(r.remaining).toBe(0)
    expect(r.canSave).toBe(true)
  })

  it('남거나 초과하면 저장할 수 없다', () => {
    const less = validateAllocation({ ...base, items: items.map((i) => (i.accountId === 'saving' ? { ...i, amount: 588_000 } : i)) })
    expect(less.remaining).toBe(12_000)
    expect(less.canSave).toBe(false)
    const more = validateAllocation({ ...base, items: items.map((i) => (i.accountId === 'saving' ? { ...i, amount: 650_000 } : i)) })
    expect(more.remaining).toBe(-50_000)
    expect(more.canSave).toBe(false)
  })

  it('고정비 통장이 고정비 합계보다 적으면 오류', () => {
    const r = validateAllocation({
      ...base,
      items: items.map((i) =>
        i.accountId === 'fixed' ? { ...i, amount: 650_000 } : i.accountId === 'living' ? { ...i, amount: 1_050_000 } : i,
      ),
    })
    expect(r.remaining).toBe(0)
    expect(r.errors).toEqual([{ type: 'fixedTooLow', accountId: 'fixed', shortBy: 50_000 }])
    expect(r.canSave).toBe(false)
  })

  it('대출 통장이 월 상환액보다 적으면 오류', () => {
    const r = validateAllocation({ ...base, items, loanMinimums: { loan: 250_000 } })
    expect(r.errors).toEqual([{ type: 'loanTooLow', accountId: 'loan', shortBy: 50_000 }])
  })

  it('생활비가 최소 생활비보다 적으면 경고만 하고 저장은 된다', () => {
    const r = validateAllocation({ ...base, items, minLivingCost: 1_100_000 })
    expect(r.warnings).toEqual([{ type: 'livingBelowMinimum', accountId: 'living', shortBy: 100_000 }])
    expect(r.canSave).toBe(true)
  })

  it('음수나 소수 금액은 오류', () => {
    const r = validateAllocation({ ...base, items: [...items, { accountId: 'x', subtype: 'free', amount: -1 }] })
    expect(r.errors).toContainEqual({ type: 'invalidAmount', accountId: 'x' })
  })
})

describe('남은 돈 생활비에 넣기', () => {
  it('남은 금액을 생활비 통장에 더한다', () => {
    const less = items.map((i) => (i.accountId === 'saving' ? { ...i, amount: 588_000 } : i))
    const filled = fillRemainderToLiving(less, 2_500_000)
    expect(filled.find((i) => i.accountId === 'living')!.amount).toBe(1_012_000)
  })

  it('초과했을 때는 바꾸지 않는다', () => {
    expect(fillRemainderToLiving(items, 2_000_000)).toBe(items)
  })
})

describe('프리셋 금액', () => {
  it('고정비와 대출 최소 상환액을 뺀 나머지에 비율 적용, 1,000원 단위 내림, 남는 돈은 생활비', () => {
    const r = presetAmounts('starter', { netPay: 2_500_000, fixedTotal: 700_000, loanMinimumTotal: 123_456 })
    // 나머지 1,676,544원
    expect(r).toEqual({
      ok: true,
      base: 1_676_544,
      amounts: { living: 839_544, installment: 419_000, invest: 0, emergency: 251_000, free: 167_000 },
    })
    if (r.ok) {
      const sum = Object.values(r.amounts).reduce((a, b) => a + b, 0)
      expect(sum).toBe(r.base)
    }
  })

  it('공격적 저축형', () => {
    const r = presetAmounts('aggressive', { netPay: 3_000_000, fixedTotal: 1_000_000, loanMinimumTotal: 0 })
    expect(r.ok && r.amounts).toEqual({ living: 700_000, installment: 700_000, invest: 300_000, emergency: 200_000, free: 100_000 })
  })

  it('직접 설정은 전부 생활비', () => {
    const r = presetAmounts('custom', { netPay: 2_000_000, fixedTotal: 500_000, loanMinimumTotal: 100_000 })
    expect(r.ok && r.amounts.living).toBe(1_400_000)
  })

  it('고정비+대출 상환액이 실수령액보다 크면 실패', () => {
    expect(presetAmounts('starter', { netPay: 1_000_000, fixedTotal: 900_000, loanMinimumTotal: 200_000 })).toEqual({ ok: false, shortBy: 100_000 })
  })
})
