import { describe, expect, it } from 'vitest'
import { amortizedPayment, applyPayment, monthlyInterest, payoffPlan } from './loan'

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
