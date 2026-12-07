import { describe, expect, it } from 'vitest'
import { planGoals, type PlanInput } from './goalPlan'

const base: PlanInput = {
  today: '2026-12-07',
  rule: { payday: 25, weekendAdjust: false },
  goals: [],
  accounts: [
    { id: 'F', name: '고정비', subtype: 'fixed', balance: 0, rate: 0 },
    { id: 'L', name: '생활비', subtype: 'living', balance: 0, rate: 0 },
    { id: 'S', name: '적금', subtype: 'installment', balance: 1_500_000, rate: 0 },
    { id: 'E', name: '비상금', subtype: 'emergency', balance: 0, rate: 0 },
    { id: 'D', name: '학자금', subtype: 'debt', balance: 0, rate: 0 },
  ],
  loans: [{ accountId: 'D', startPrincipal: 1_200_000, principal: 900_000, rate: 0, monthlyPayment: 100_000 }],
  monthly: { S: 100_000, E: 0 },
  netPay: 2_500_000,
  fixedTotal: 650_000,
  minLivingCost: 800_000,
}

describe('목표 화면 계산', () => {
  it('같은 통장의 목표는 우선순위대로 잔액을 나눠 갖고, 월 필요액·진행률·예상 달성을 계산한다', () => {
    const r = planGoals({
      ...base,
      goals: [
        { id: 'trip', name: '여행', priority: 2, type: 'saving', targetAmount: 2_000_000, termMonths: 10, accountId: 'S' },
        { id: 'pc', name: '노트북', priority: 1, type: 'saving', targetAmount: 1_000_000, termMonths: 5, accountId: 'S' },
      ],
    })
    const [pc, trip] = r.views
    expect(pc).toMatchObject({ current: 1_000_000, need: 0, progress: 100, etaMonths: 0 })
    expect(trip).toMatchObject({ current: 500_000, need: 150_000, progress: 25, needRatio: 6 })
    // 적금 잔액 150만 + 월 10만 → 앞 순위 포함 합 300만에 15개월 뒤
    expect(trip.etaMonths).toBe(15)
    expect(trip.etaDate).toBe('2028-02-25')
  })
  it('부채 목표: 진행률은 갚은 원금, 월 필요액은 기간 안에 끝내는 추가분', () => {
    const r = planGoals({ ...base, goals: [{ id: 'd', name: '학자금', priority: 1, type: 'debt', targetAmount: 1_200_000, termMonths: 6, accountId: 'D' }] })
    expect(r.views[0]).toMatchObject({ current: 300_000, progress: 25, need: 50_000, etaMonths: 9 })
  })
  it('저축 가능 금액이 모자라면 첫 부족 목표와 해결안을 알려 준다', () => {
    const r = planGoals({
      ...base,
      goals: [{ id: 'car', name: '차', priority: 1, type: 'saving', targetAmount: 12_000_000, termMonths: 10, accountId: 'E' }],
    })
    // 저축 가능 = 2,500,000 − 650,000 − 100,000 − 800,000 = 950,000 < 1,200,000
    expect(r.priority?.savable).toBe(950_000)
    expect(r.firstShortName).toBe('차')
    expect(r.fixes[0]).toBe('차 목표 기간을 3개월 늘리면 월 924,000원')
    expect(r.fixes).toContain('최소 생활비를 250,000원 줄이면 모두 달성 가능')
  })
  it('목표일이 지났으면 기간을 다시 입력하게 한다', () => {
    const r = planGoals({ ...base, goals: [{ id: 'x', name: 'x', priority: 1, type: 'saving', targetAmount: 100, targetDate: '2026-01-01', accountId: 'E' }] })
    expect(r.views[0].needsTerm).toBe(true)
    expect(r.views[0].need).toBe(0)
  })
})
