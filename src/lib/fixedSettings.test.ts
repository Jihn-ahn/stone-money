import { describe, expect, it } from 'vitest'
import { categoryDeleteBlock, checkCategoryName, checkFixedItem, cycleFixedTotal, fixedOverPay, syncPlan } from './fixedSettings'

const cycle = { start: '2026-11-25', end: '2026-12-24' } // 대표 달 12월
const rent = { id: 'rent', kind: 'monthly' as const, amount: 500_000, active: true, dueDay: 1 }
const car = { id: 'car', kind: 'annual' as const, amount: 600_000, active: true, dueMonth: 3 } // 12·1·2·3월 → 150,000

describe('고정비 항목 입력 검사', () => {
  it('매달 항목은 이름·금액·납부일(1~31)이 필요하다', () => {
    expect(checkFixedItem({ kind: 'monthly', name: '월세', amount: 500_000, dueDay: 1 })).toEqual([])
    expect(checkFixedItem({ kind: 'monthly', name: ' ', amount: null, dueDay: 32 })).toHaveLength(3)
  })
  it('연간 항목은 납부월이 필요하다', () => {
    expect(checkFixedItem({ kind: 'annual', name: '자동차보험', amount: 600_000, dueMonth: null })).toEqual(['납부월을 골라 주세요.'])
  })
  it('합계 항목은 이름·금액만 본다', () => {
    expect(checkFixedItem({ kind: 'lumpSum', name: '고정비 합계', amount: 300_000 })).toEqual([])
  })
})

describe('고정비 합계 한도', () => {
  it('실수령액보다 크면 차액을 알려 준다', () => {
    expect(fixedOverPay(2_600_000, 2_500_000)).toContain('100,000원')
    expect(fixedOverPay(2_500_000, 2_500_000)).toBeNull()
  })
  it('이번 주기 합계 = 매달 금액 + 연간 적립액', () => {
    expect(cycleFixedTotal([rent, car], cycle, [])).toBe(650_000)
  })
})

describe('이번 주기 납부 목록 맞추기', () => {
  const pay = (id: string, fixedExpenseId: string, plannedAmount: number, paid = false) => ({ id, cycleId: cycle.start, fixedExpenseId, plannedAmount, paid })

  it('새 항목은 추가한다 (연간은 적립액)', () => {
    const plan = syncPlan([rent, car], cycle, [], [pay('p1', 'rent', 500_000)])
    expect(plan.add).toEqual([{ cycleId: cycle.start, fixedExpenseId: 'car', plannedAmount: 150_000 }])
    expect(plan.update).toEqual([])
    expect(plan.remove).toEqual([])
  })
  it('안 낸 줄은 금액을 고치고, 낸 줄은 그대로 둔다', () => {
    const changed = [{ ...rent, amount: 550_000 }, { ...car, amount: 800_000 }]
    const plan = syncPlan(changed, cycle, [], [pay('p1', 'rent', 500_000, true), pay('p2', 'car', 150_000)])
    expect(plan.update).toEqual([{ id: 'p2', plannedAmount: 200_000 }])
    expect(plan.add).toEqual([])
  })
  it('지운 항목의 안 낸 줄만 지운다', () => {
    const plan = syncPlan([rent], cycle, [], [pay('p1', 'rent', 500_000), pay('p2', 'car', 150_000), pay('p3', 'old', 10_000, true)])
    expect(plan.remove).toEqual(['p2'])
  })
  it('다른 주기 줄은 건드리지 않는다', () => {
    const other = { id: 'x', cycleId: '2026-10-25', fixedExpenseId: 'gone', plannedAmount: 1, paid: false }
    expect(syncPlan([], cycle, [], [other]).remove).toEqual([])
  })
})

describe('카테고리', () => {
  it('이름이 비었거나 겹치면 안 된다', () => {
    expect(checkCategoryName('  ', [])).toBe('이름을 적어 주세요.')
    expect(checkCategoryName('식비 ', ['식비', '교통'])).toContain('이미 있어요')
    expect(checkCategoryName('반려동물', ['식비'])).toBeNull()
  })
  it("'기타'는 지울 수 없다", () => {
    expect(categoryDeleteBlock({ name: '기타', isFallback: true })).not.toBeNull()
    expect(categoryDeleteBlock({ name: '식비', isFallback: false })).toBeNull()
  })
})
