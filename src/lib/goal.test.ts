import { describe, expect, it } from 'vitest'
import {
  addCycles,
  cyclesUntil,
  debtGoalNeed,
  depositReaches,
  fillGoals,
  interestModeOf,
  monthlyNeed,
  monthsToReach,
  priorityAllocation,
  solutions,
} from './goal'

const rule = { payday: 25, weekendAdjust: false }

describe('월 필요액 (1,000원 단위 올림)', () => {
  it('이율 0: (목표 − 현재) ÷ 개월', () => {
    expect(monthlyNeed(1_200_000, 0, 0, 12, 'none')).toBe(100_000)
    expect(monthlyNeed(1_000_000, 0, 0, 3, 'none')).toBe(334_000)
  })
  it('단리(적금): 매달 10만 원 × 12개월 × 연 3.6% = 1,223,400', () => {
    expect(monthlyNeed(1_223_400, 0, 3.6, 12, 'simple')).toBe(100_000)
  })
  it('월복리: 매달 10만 원 × 12개월 × 연 12% = 1,268,250', () => {
    expect(monthlyNeed(1_268_250, 0, 12, 12, 'compound')).toBe(100_000)
  })
  it('지금 모은 돈만으로 되면 0', () => {
    expect(monthlyNeed(1_000_000, 1_200_000, 0, 12, 'none')).toBe(0)
    expect(monthlyNeed(1_126_000, 1_000_000, 12, 12, 'compound')).toBe(0)
  })
  it('이자 방식: 적금·예금 단리, 투자·비상금 복리, 이율 0이면 없음', () => {
    expect(interestModeOf('installment', 3)).toBe('simple')
    expect(interestModeOf('invest', 5)).toBe('compound')
    expect(interestModeOf('emergency', 0)).toBe('none')
  })
})

describe('목표일까지 주기 수', () => {
  it('오늘 주기부터 목표일 주기까지 센다', () => {
    expect(cyclesUntil('2026-12-07', '2026-12-20', rule)).toBe(1)
    expect(cyclesUntil('2026-12-07', '2027-01-30', rule)).toBe(3)
  })
  it('지난 날짜면 0', () => {
    expect(cyclesUntil('2026-12-07', '2026-12-01', rule)).toBe(0)
  })
  it('n번째 다음 주기 시작일', () => {
    expect(addCycles('2026-12-07', 2, rule)).toBe('2027-01-25')
  })
})

describe('통장 잔액을 우선순위대로 채우기', () => {
  it('1순위를 다 채우고 남는 돈을 다음 순위로', () => {
    const r = fillGoals(1_500_000, [
      { id: 'A', target: 1_000_000 },
      { id: 'B', target: 1_000_000 },
      { id: 'C', target: 500_000 },
    ])
    expect(r).toEqual({ filled: { A: 1_000_000, B: 500_000, C: 0 }, currentId: 'B', nextId: 'C' })
  })
  it('모두 채웠으면 채우는 중인 목표 없음', () => {
    expect(fillGoals(100, [{ id: 'A', target: 100 }]).currentId).toBeNull()
  })
})

describe('우선순위 배분', () => {
  const base = { netPay: 2_500_000, fixedAccountId: 'F', livingAccountId: 'L', fixedTotal: 650_000, loanMinimums: { D: 88_849 }, minLivingCost: 800_000 }
  it('고정비 → 대출 최소 → 최소 생활비 → 목표 순, 모자라면 아래 목표가 덜 받는다', () => {
    const r = priorityAllocation({
      ...base,
      goals: [
        { id: 'g1', accountId: 'S', need: 500_000 },
        { id: 'g2', accountId: 'E', need: 600_000 },
      ],
    })
    expect(r.savable).toBe(961_151)
    expect(r.received).toEqual({ g1: 500_000, g2: 461_151 })
    expect(r.amounts).toEqual({ F: 650_000, D: 88_849, L: 800_000, S: 500_000, E: 461_151 })
    expect(r.firstShortId).toBe('g2')
    expect(r.shortfall).toBe(138_849)
  })
  it('남는 돈은 생활비로, 합계는 실수령액', () => {
    const r = priorityAllocation({ ...base, goals: [{ id: 'g1', accountId: 'S', need: 100_000 }] })
    expect(r.amounts.L).toBe(800_000 + 861_151)
    expect(Object.values(r.amounts).reduce((s, v) => s + v, 0)).toBe(2_500_000)
    expect(r.firstShortId).toBeNull()
  })
  it('같은 통장에 목표가 둘이면 금액을 더한다', () => {
    const r = priorityAllocation({
      ...base,
      goals: [
        { id: 'g1', accountId: 'S', need: 100_000 },
        { id: 'g2', accountId: 'S', need: 50_000 },
      ],
    })
    expect(r.amounts.S).toBe(150_000)
  })
})

describe('달성 불가 해결안', () => {
  it('기간 늘리기, 목표 낮추기, 최소 생활비 줄이기를 숫자로', () => {
    const goal = { name: '여행', target: 1_200_000, current: 0, ratePct: 0, months: 12, mode: 'none' as const }
    expect(solutions(goal, 60_000, 40_000, 800_000)).toEqual([
      '여행 목표 기간을 8개월 늘리면 월 60,000원',
      '여행 목표 금액을 720,000원으로 낮추면 월 60,000원',
      '최소 생활비를 40,000원 줄이면 모두 달성 가능',
    ])
  })
  it('부족분이 최소 생활비보다 크면 생활비 안은 빼고, 받은 돈이 0이면 기간·금액 안도 없다', () => {
    const goal = { name: '차', target: 10_000_000, current: 0, ratePct: 0, months: 10, mode: 'none' as const }
    expect(solutions(goal, 0, 1_000_000, 500_000)).toEqual([])
  })
})

describe('예상 달성 시점', () => {
  it('지금 배분액으로 목표 금액에 닿는 개월 수', () => {
    expect(monthsToReach(0, 100_000, 0, 'none', 350_000)).toBe(4)
    expect(monthsToReach(400_000, 0, 0, 'none', 350_000)).toBe(0)
    expect(monthsToReach(0, 0, 0, 'none', 350_000)).toBeNull()
  })
})

describe('부채·예금 목표', () => {
  it('부채 목표: 기간 안에 갚는 상환액에서 최소 상환액을 뺀 추가분', () => {
    expect(debtGoalNeed(1_200_000, 0, 12, 60_000)).toBe(40_000)
    expect(debtGoalNeed(1_200_000, 0, 12, 200_000)).toBe(0)
  })
  it('예금 목표: 만기 금액이 목표에 닿는지', () => {
    expect(depositReaches(10_000_000, 3, 12, 10_300_000)).toBe(true)
    expect(depositReaches(10_000_000, 3, 12, 10_400_000)).toBe(false)
  })
})
