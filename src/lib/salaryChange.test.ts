import { describe, expect, it } from 'vitest'
import { applyAdjustments, checkAdjustments, defaultAdjustments, reducibleAmount, type CycleItem } from './salaryChange'

const items: CycleItem[] = [
  { accountId: 'living', subtype: 'living', name: '생활비 통장', amount: 900_000 },
  { accountId: 'fixed', subtype: 'fixed', name: '고정비 통장', amount: 650_000 },
  { accountId: 'loan', subtype: 'debt', name: '학자금', amount: 120_000 },
  { accountId: 'saving', subtype: 'installment', name: '적금', amount: 400_000 },
  { accountId: 'free', subtype: 'free', name: '자유 통장', amount: 100_000 },
]
const mins = { loan: 88_849 }

describe('차액만 처리', () => {
  it('줄일 수 있는 금액: 고정비 0, 대출은 최소 상환액 초과분만', () => {
    expect(reducibleAmount(items[1], mins)).toBe(0)
    expect(reducibleAmount(items[2], mins)).toBe(31_151)
    expect(reducibleAmount(items[3], mins)).toBe(400_000)
  })

  it('늘어나면 기본으로 생활비에 전부', () => {
    expect(defaultAdjustments(items, 200_000, mins)).toEqual({ living: 200_000 })
  })

  it('줄어들면 아래쪽 통장부터 빼고, 고정비는 건너뛴다', () => {
    expect(defaultAdjustments(items, -150_000, mins)).toEqual({ free: 100_000, saving: 50_000 })
    expect(defaultAdjustments(items, -560_000, mins)).toEqual({ free: 100_000, saving: 400_000, loan: 31_151, living: 28_849 })
  })

  it('합계가 차액과 다르면 안내', () => {
    expect(checkAdjustments(items, -150_000, { free: 100_000 }, mins)).toEqual(['아직 50,000원을 더 정해 주세요.'])
    expect(checkAdjustments(items, 100_000, { living: 120_000 }, mins)).toEqual(['20,000원만큼 많아요. 조금 줄여 주세요.'])
    expect(checkAdjustments(items, -150_000, { free: 100_000, saving: 50_000 }, mins)).toEqual([])
  })

  it('고정비 통장과 대출 최소 상환액은 줄일 수 없다', () => {
    expect(checkAdjustments(items, -50_000, { fixed: 50_000 }, mins)).toEqual(['고정비 통장은 줄일 수 없어요.'])
    expect(checkAdjustments(items, -40_000, { loan: 40_000 }, mins)).toEqual(['학자금은 월 상환액 아래로 줄일 수 없어요. (최대 31,151원)'])
  })

  it('조정 반영', () => {
    const next = applyAdjustments(items, -150_000, { free: 100_000, saving: 50_000 })
    expect(next.map((i) => i.amount)).toEqual([900_000, 650_000, 120_000, 350_000, 0])
    expect(applyAdjustments(items, 200_000, { living: 200_000 })[0].amount).toBe(1_100_000)
  })
})
