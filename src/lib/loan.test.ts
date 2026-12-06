import { describe, expect, it } from 'vitest'
import { amortizedPayment, applyPayment, monthlyInterest, payoffPlan, extraRepaymentOptions, monthlyExtraEffect } from './loan'

describe('원리금균등 월 상환액', () => {
  it('100만 원, 연 12%, 12개월 → 88,849원 (원 단위 올림)', () => {
    expect(amortizedPayment(1_000_000, 12, 12)).toBe(88_849)
  })

  it('이율 0이면 잔액 ÷ 개월 수', () => {
    expect(amortizedPayment(1_200_000, 0, 12)).toBe(100_000)
    expect(amortizedPayment(1_000_000, 0, 3)).toBe(333_334)
  })

  it('계산한 상환액으로 갚으면 정해진 개월 안에 끝난다', () => {
    const p = amortizedPayment(10_000_000, 4.5, 36)
    expect(payoffPlan(10_000_000, 4.5, p)?.months).toBe(36)
  })
})

describe('상환 1회 반영', () => {
  it('이자 = 남은 원금 × 연이율/12, 나머지가 원금 상환', () => {
    expect(monthlyInterest(1_000_000, 12)).toBe(10_000)
    expect(applyPayment(1_000_000, 12, 88_849)).toEqual({
      interestPart: 10_000,
      principalPart: 78_849,
      paid: 88_849,
      newPrincipal: 921_151,
    })
  })

  it('이자만 내면 원금이 줄지 않는다 (거치기간)', () => {
    const r = applyPayment(5_000_000, 2.4, 10_000)
    expect(r).toEqual({ interestPart: 10_000, principalPart: 0, paid: 10_000, newPrincipal: 5_000_000 })
  })

  it('남은 원금보다 많이 갚지 않는다', () => {
    const r = applyPayment(50_000, 12, 100_000)
    expect(r.principalPart).toBe(50_000)
    expect(r.paid).toBe(50_500)
    expect(r.newPrincipal).toBe(0)
  })
})

describe('예상 완납', () => {
  it('개월 수와 이자 합계', () => {
    const plan = payoffPlan(1_000_000, 12, 88_849)
    expect(plan?.months).toBe(12)
    expect(plan!.totalInterest).toBeGreaterThan(66_000)
    expect(plan!.totalInterest).toBeLessThan(66_300)
  })

  it('이자보다 적게 갚으면 끝나지 않는다', () => {
    expect(payoffPlan(5_000_000, 2.4, 10_000)).toBeNull()
  })
})

describe('추가 상환 비교', () => {
  it('이율 0: 30만 원 추가 상환 → 기간 3개월 단축 또는 월 25,000원 감소', () => {
    const r = extraRepaymentOptions(1_200_000, 0, 100_000, 300_000)!
    expect(r.shortenTerm).toMatchObject({ monthsSaved: 3, newMonths: 9, newPayment: 100_000, interestSaved: 0 })
    expect(r.lowerPayment).toMatchObject({ paymentDrop: 25_000, newPayment: 75_000, newMonths: 12, interestSaved: 0 })
  })
  it('이자가 있으면 기간 단축이 이자를 더 아낀다', () => {
    const r = extraRepaymentOptions(1_000_000, 12, 88_849, 300_000)!
    expect(r.shortenTerm.newMonths).toBeLessThan(12)
    expect(r.shortenTerm.interestSaved).toBeGreaterThan(r.lowerPayment.interestSaved)
    expect(r.lowerPayment.interestSaved).toBeGreaterThan(0)
  })
  it('매달 5만 원 더 갚으면 4개월 빨리 끝난다', () => {
    expect(monthlyExtraEffect(1_200_000, 0, 100_000, 50_000)).toEqual({ monthsSaved: 4, interestSaved: 0, months: 8 })
  })
})
