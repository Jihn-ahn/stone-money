import { describe, expect, it } from 'vitest'
import { compoundFuture, depositMaturity, installmentMaturity, loanProgress, maturedEstimate, monthsLater, monthsUntil, savingEstimate } from './savings'

describe('개월 수', () => {
  it('꽉 채운 개월 수만 센다', () => {
    expect(monthsUntil('2026-12-07', '2027-06-07')).toBe(6)
    expect(monthsUntil('2026-12-07', '2027-06-06')).toBe(5)
    expect(monthsUntil('2026-12-07', '2026-12-01')).toBe(0)
  })
  it('n개월 뒤 날짜 (없는 날은 말일)', () => {
    expect(monthsLater('2026-01-31', 1)).toBe('2026-02-28')
    expect(monthsLater('2026-12-07', 13)).toBe('2028-01-07')
  })
})

describe('적금 만기 예상 (단리, 세전)', () => {
  it('매달 10만 원, 연 3.6%, 12개월: 원금 120만 + 이자 23,400', () => {
    // 이자 = 100,000 × 0.003 × 12×13/2 = 23,400
    expect(installmentMaturity(0, 100_000, 3.6, 12)).toBe(1_223_400)
  })
  it('지금 잔액에도 남은 기간 이자가 붙는다', () => {
    // 1,000,000 × 0.003 × 6 = 18,000
    expect(installmentMaturity(1_000_000, 0, 3.6, 6)).toBe(1_018_000)
  })
  it('이율 0이면 넣은 돈 그대로', () => {
    expect(installmentMaturity(500_000, 100_000, 0, 5)).toBe(1_000_000)
  })
})

describe('예금·복리', () => {
  it('예금: 1,000만 원, 연 3%, 12개월 → 이자 30만', () => {
    expect(depositMaturity(10_000_000, 3, 12)).toBe(10_300_000)
  })
  it('월복리: 이율 0이면 단순 합', () => {
    expect(compoundFuture(100_000, 50_000, 0, 12)).toBe(700_000)
  })
  it('월복리: 100만 원, 연 12%, 12개월 → 1,126,825', () => {
    expect(compoundFuture(1_000_000, 0, 12, 12)).toBe(1_126_825)
  })
})

describe('통장 카드 예상치', () => {
  const today = '2026-12-07'
  it('만기일 있는 적금은 만기 예상 수령액', () => {
    expect(savingEstimate({ subtype: 'installment', balance: 0, rate: 3.6, maturityDate: '2027-12-07' }, 100_000, today)).toEqual({
      label: '만기 예상 수령액',
      amount: 1_223_400,
    })
  })
  it('만기일이 지났으면 안내', () => {
    expect(savingEstimate({ subtype: 'deposit', balance: 5_000_000, rate: 3, maturityDate: '2026-12-01' }, 0, today)?.label).toBe('만기일이 됐어요')
  })
  it('투자·비상금은 1년 뒤 예상, 만기일 없는 예금은 없음', () => {
    expect(savingEstimate({ subtype: 'emergency', balance: 0, rate: 0, maturityDate: undefined }, 100_000, today)).toEqual({ label: '1년 뒤 예상', amount: 1_200_000 })
    expect(savingEstimate({ subtype: 'deposit', balance: 1, rate: 3 }, 0, today)).toBeNull()
  })
})

describe('대출 진행 상황', () => {
  it('갚은 비율과 예상 완납 달', () => {
    const r = loanProgress({ startPrincipal: 1_000_000, principal: 750_000, rate: 0, monthlyPayment: 250_000 }, '2026-12-07')
    expect(r).toEqual({ progress: 25, payoffMonths: 3, payoffDate: '2027-03-07', futureInterest: 0 })
  })
  it('이자보다 적게 갚으면 완납 시점을 계산할 수 없다', () => {
    expect(loanProgress({ startPrincipal: 1_000_000, principal: 1_000_000, rate: 12, monthlyPayment: 5_000 }, '2026-12-07').payoffMonths).toBeNull()
  })
  it('다 갚았으면 100%', () => {
    expect(loanProgress({ startPrincipal: 1_000_000, principal: 0, rate: 3, monthlyPayment: 0 }, '2026-12-07').progress).toBe(100)
  })
})

describe('만기 수령액 기본값', () => {
  it('적금: 월 10만 원 12개월, 연 3.6% → 이자 10만×0.003×78 = 23,400원', () => {
    expect(maturedEstimate('installment', 1_200_000, 100_000, 3.6)).toBe(1_223_400)
  })
  it('예금이나 매달 넣는 금액이 없으면 잔액 그대로', () => {
    expect(maturedEstimate('deposit', 5_000_000, 0, 4)).toBe(5_000_000)
    expect(maturedEstimate('installment', 1_200_000, 0, 3.6)).toBe(1_200_000)
  })
})
