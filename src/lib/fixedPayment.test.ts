import { describe, expect, it } from 'vitest'
import {
  accruedSince,
  adjustForFixedTotal,
  defaultPayAmount,
  dueDateInCycle,
  isPayable,
  payStatus,
  paySummary,
  planFixedPayments,
  type FixedExpenseLike,
} from './fixedPayment'

const rent: FixedExpenseLike = { id: 'rent', kind: 'monthly', amount: 500_000, active: true, dueDay: 1 }
const car: FixedExpenseLike = { id: 'car', kind: 'annual', amount: 600_000, active: true, dueMonth: 3 }
const off: FixedExpenseLike = { id: 'off', kind: 'monthly', amount: 9_000, active: false, dueDay: 5 }

// 12/25~1/24 주기는 1월, 2/25~3/24는 3월
const jan = { start: '2026-12-25', end: '2027-01-24' }
const feb = { start: '2027-01-25', end: '2027-02-24' }
const mar = { start: '2027-02-25', end: '2027-03-24' }

describe('주기별 고정비 목록', () => {
  it('매달은 그 금액, 연간은 남은 금액 ÷ 남은 주기, 쉬는 항목은 빠진다', () => {
    const rows = planFixedPayments([rent, car, off], jan, [])
    expect(rows).toEqual([
      { cycleId: '2026-12-25', fixedExpenseId: 'rent', plannedAmount: 500_000 },
      { cycleId: '2026-12-25', fixedExpenseId: 'car', plannedAmount: 200_000 }, // 1·2·3월
    ])
  })

  it('이미 적립한 금액을 빼고 다시 계산한다', () => {
    const history = [{ cycleId: '2026-12-25', fixedExpenseId: 'car', plannedAmount: 150_000 }]
    // 2월 주기: (600,000 − 150,000) ÷ 2 = 225,000
    expect(planFixedPayments([car], feb, history)[0].plannedAmount).toBe(225_000)
  })

  it('납부한 다음 주기부터는 12개월로 나눈다', () => {
    const paid = { ...car, lastPaidCycleId: mar.start }
    const history = [{ cycleId: mar.start, fixedExpenseId: 'car', plannedAmount: 200_000 }]
    expect(planFixedPayments([paid], { start: '2027-03-25', end: '2027-04-24' }, history)[0].plannedAmount).toBe(50_000)
  })

  it('적립 현황: 마지막 납부 다음부터 합친다', () => {
    const history = [
      { cycleId: '2026-11-25', fixedExpenseId: 'car', plannedAmount: 100_000 },
      { cycleId: '2026-12-25', fixedExpenseId: 'car', plannedAmount: 200_000 },
      { cycleId: '2027-01-25', fixedExpenseId: 'car', plannedAmount: 200_000 },
    ]
    const paidNov = { ...car, lastPaidCycleId: '2026-11-25' }
    expect(accruedSince(history, paidNov, '2027-01-25', true)).toBe(400_000)
    expect(accruedSince(history, paidNov, '2027-01-25', false)).toBe(200_000)
  })

  it('연간 지출은 납부월 주기에만 낸다', () => {
    expect(isPayable(car, feb)).toBe(false)
    expect(isPayable(car, mar)).toBe(true)
    expect(isPayable(rent, feb)).toBe(true)
    expect(defaultPayAmount(car, 200_000)).toBe(600_000)
    expect(defaultPayAmount(rent, 500_000)).toBe(500_000)
  })
})

describe('납부일과 상태', () => {
  it('주기 안의 납부일 (없는 날짜는 말일)', () => {
    expect(dueDateInCycle(jan, 1)).toBe('2027-01-01')
    expect(dueDateInCycle(jan, 28)).toBe('2026-12-28')
    expect(dueDateInCycle(feb, 31)).toBe('2027-01-31')
    expect(dueDateInCycle(feb, 10)).toBe('2027-02-10')
    expect(dueDateInCycle({ start: '2027-01-31', end: '2027-02-27' }, 30)).toBe('2027-02-28')
  })

  it('지남 / 오늘 / 3일 안 / 나중 / 납부 완료', () => {
    expect(payStatus(false, '2027-01-01', '2027-01-02')).toBe('overdue')
    expect(payStatus(false, '2027-01-01', '2027-01-01')).toBe('today')
    expect(payStatus(false, '2027-01-04', '2027-01-01')).toBe('soon')
    expect(payStatus(false, '2027-01-05', '2027-01-01')).toBe('later')
    expect(payStatus(true, '2027-01-01', '2027-01-09')).toBe('paid')
  })
})

describe('고정비 합계 변화 반영', () => {
  it('늘어나면 생활비에서 빼고, 줄면 생활비에 더한다', () => {
    expect(adjustForFixedTotal(650_000, 900_000, 700_000)).toEqual({ fixed: 700_000, living: 850_000, delta: 50_000 })
    expect(adjustForFixedTotal(650_000, 900_000, 600_000)).toEqual({ fixed: 600_000, living: 950_000, delta: -50_000 })
  })

  it('생활비가 모자라면 생활비 0원까지만', () => {
    expect(adjustForFixedTotal(650_000, 30_000, 700_000)).toEqual({ fixed: 680_000, living: 0, delta: 30_000 })
  })
})

describe('납부 현황', () => {
  it('낸 항목 수와 아직 낼 금액', () => {
    expect(
      paySummary([
        { paid: true, dueAmount: 500_000 },
        { paid: false, dueAmount: 55_000 },
        { paid: false, dueAmount: 600_000 },
      ]),
    ).toEqual({ paidCount: 1, total: 3, unpaidAmount: 655_000 })
  })
})
