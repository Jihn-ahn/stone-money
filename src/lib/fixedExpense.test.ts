import { describe, expect, it } from 'vitest'
import { accrualMonths, annualAccrual, cycleMonth, fixedTotal } from './fixedExpense'

describe('주기를 대표하는 달', () => {
  it('주기 가운데 날짜의 달', () => {
    expect(cycleMonth({ start: '2026-12-25', end: '2027-01-24' })).toBe(1)
    expect(cycleMonth({ start: '2026-12-01', end: '2026-12-31' })).toBe(12)
  })
})

describe('연간 지출 적립', () => {
  it('납부월까지 남은 주기 수 (납부월 포함, 연말 넘김)', () => {
    expect(accrualMonths(12, 3)).toBe(4)
    expect(accrualMonths(3, 3)).toBe(1)
    expect(accrualMonths(4, 3)).toBe(12)
    expect(accrualMonths(3, 3, true)).toBe(12)
  })

  it('매 주기 다시 계산하면 납부월에 딱 맞게 모이고, 납부 후에는 12개월로 나눈다', () => {
    const annualAmount = 600_000
    let accrued = 0
    const months = [12, 1, 2, 3]
    const plan = months.map((m) => {
      const a = annualAccrual({ annualAmount, accrued, currentMonth: m, dueMonth: 3 })
      accrued += a
      return a
    })
    expect(plan).toEqual([150_000, 150_000, 150_000, 150_000])
    expect(accrued).toBe(600_000)
    // 3월에 납부 → 4월부터 적립 0에서 다시 시작
    expect(annualAccrual({ annualAmount, accrued: 0, currentMonth: 4, dueMonth: 3 })).toBe(50_000)
  })

  it('1,000원 단위 올림', () => {
    expect(annualAccrual({ annualAmount: 1_000_000, accrued: 0, currentMonth: 12, dueMonth: 6 })).toBe(143_000)
  })

  it('이미 다 모았으면 0원', () => {
    expect(annualAccrual({ annualAmount: 300_000, accrued: 310_000, currentMonth: 2, dueMonth: 3 })).toBe(0)
  })

  it('고정비 합계 = 매달 고정비 + 연간 적립액', () => {
    expect(fixedTotal([500_000, 55_000], [150_000, 20_000])).toBe(725_000)
  })
})
