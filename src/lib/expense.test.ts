import { describe, expect, it } from 'vitest'
import { categoryTotals, expenseShortfall } from './expense'

describe('카테고리별 합계', () => {
  it('합치고 큰 순서로 정렬, 비율 계산', () => {
    const r = categoryTotals([
      { accountId: 'a', categoryId: 'food', amount: 10_000 },
      { accountId: 'a', categoryId: 'bus', amount: 30_000 },
      { accountId: 'b', categoryId: 'food', amount: 20_000 },
    ])
    expect(r).toEqual([
      { categoryId: 'food', total: 30_000, ratio: 0.5 },
      { categoryId: 'bus', total: 30_000, ratio: 0.5 },
    ])
  })

  it('지출이 없으면 빈 목록', () => {
    expect(categoryTotals([])).toEqual([])
  })
})

describe('지출 잔액 부족', () => {
  const balances = { living: 50_000, free: 10_000 }

  it('새 지출: 잔액 안이면 0, 넘으면 부족한 금액', () => {
    expect(expenseShortfall(balances, null, { accountId: 'living', amount: 50_000 })).toBe(0)
    expect(expenseShortfall(balances, null, { accountId: 'living', amount: 62_000 })).toBe(12_000)
  })

  it('같은 통장에서 고칠 때는 원래 금액을 되돌려 계산', () => {
    expect(expenseShortfall(balances, { accountId: 'living', amount: 30_000 }, { accountId: 'living', amount: 80_000 })).toBe(0)
    expect(expenseShortfall(balances, { accountId: 'living', amount: 30_000 }, { accountId: 'living', amount: 90_000 })).toBe(10_000)
  })

  it('다른 통장으로 옮길 때는 옮길 통장 잔액으로 계산', () => {
    expect(expenseShortfall(balances, { accountId: 'living', amount: 30_000 }, { accountId: 'free', amount: 15_000 })).toBe(5_000)
  })
})
