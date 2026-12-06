import { describe, expect, it } from 'vitest'
import { refillPlan, scaleAllocation, splitByGoals, splitByRatio, splitProblem } from './income'

describe('수입 추가 나누기', () => {
  it('평소 비율 그대로, 남는 원은 생활비', () => {
    expect(splitByRatio(1_000_000, [{ accountId: 'A', amount: 500_000 }, { accountId: 'B', amount: 300_000 }, { accountId: 'L', amount: 200_000 }], 'L')).toEqual({
      A: 500_000,
      B: 300_000,
      L: 200_000,
    })
    expect(splitByRatio(100, [{ accountId: 'A', amount: 1 }, { accountId: 'B', amount: 2 }], 'L')).toEqual({ A: 33, B: 66, L: 1 })
  })
  it('목표 우선순위대로 채우고 남는 돈은 생활비', () => {
    expect(splitByGoals(500_000, [{ accountId: 'S', remaining: 300_000 }, { accountId: 'E', remaining: 100_000 }], 'L')).toEqual({ S: 300_000, E: 100_000, L: 100_000 })
  })
})

describe('수입 변경: 비율 그대로 늘리기', () => {
  it('고정비는 그대로, 대출은 최소 이상, 나머지는 비율(1,000원 내림), 남는 돈은 생활비', () => {
    const items = [
      { accountId: 'F', subtype: 'fixed', amount: 650_000 },
      { accountId: 'L', subtype: 'living', amount: 800_000 },
      { accountId: 'D', subtype: 'debt', amount: 88_849 },
      { accountId: 'S', subtype: 'installment', amount: 500_000 },
      { accountId: 'E', subtype: 'emergency', amount: 461_151 },
    ]
    const r = scaleAllocation(items, 2_500_000, 3_000_000, { D: 88_849 })
    expect(r).toEqual({ F: 650_000, D: 106_000, S: 600_000, E: 553_000, L: 1_091_000 })
    const down = scaleAllocation(items, 2_500_000, 2_000_000, { D: 88_849 })
    expect(down.D).toBe(88_849)
    expect(Object.values(down).reduce((s, v) => s + v, 0)).toBe(2_000_000)
  })
})

describe('비상금 다시 채우기', () => {
  it('배분액이 있으면 그 금액으로 몇 개월', () => {
    expect(refillPlan(300_000, 100_000)).toEqual({ perMonth: 100_000, months: 3 })
  })
  it('없으면 6개월에 나눠서 (1,000원 올림)', () => {
    expect(refillPlan(250_000, 0)).toEqual({ perMonth: 42_000, months: 6 })
  })
})

describe('나눠 옮기기 합계', () => {
  it('합계가 같아야 한다', () => {
    expect(splitProblem(100, { a: 60, b: 40 })).toBeNull()
    expect(splitProblem(100, { a: 50, b: null })).toBe('50원이 남았어요. 다 나눠 주세요.')
    expect(splitProblem(100, { a: 150 })).toBe('50원 초과했어요.')
  })
})
