import { describe, expect, it } from 'vitest'
import { entryAt, planCycles } from './cycles'

const salary = [{ effectiveFrom: '2026-11-25', netPay: 2_500_000, payday: 25, weekendAdjust: true }]
const rules = [
  {
    effectiveFrom: '2026-11-25',
    items: [
      { accountId: 'living', amount: 1_000_000 },
      { accountId: 'fixed', amount: 1_500_000 },
      { accountId: 'free', amount: 0 },
    ],
  },
]

describe('주기 계획', () => {
  it('저장된 주기가 없으면 오늘이 속한 첫 주기 (0원 항목은 빼고)', () => {
    const p = planCycles('2026-12-05', null, salary, rules)
    expect(p).toHaveLength(1)
    expect(p[0].cycle).toEqual({ start: '2026-11-25', end: '2026-12-24' })
    expect(p[0].isFirst).toBe(true)
    expect(p[0].salary).toBe(2_500_000)
    expect(p[0].items.map((i) => i.accountId)).toEqual(['living', 'fixed'])
  })

  it('아직 주기가 안 끝났으면 새로 만들지 않는다', () => {
    expect(planCycles('2026-12-24', { start: '2026-11-25', end: '2026-12-24' }, salary, rules)).toEqual([])
  })

  it('월급일이 지나면 다음 주기를, 오래 안 열었으면 밀린 주기를 모두 만든다 (연말 넘김)', () => {
    const p = planCycles('2027-02-01', { start: '2026-11-25', end: '2026-12-24' }, salary, rules)
    expect(p.map((x) => x.cycle)).toEqual([
      { start: '2026-12-25', end: '2027-01-24' },
      { start: '2027-01-25', end: '2027-02-24' },
    ])
    expect(p.every((x) => !x.isFirst)).toBe(true)
  })

  it('월급이 바뀐 주기부터 새 금액과 새 분배 규칙을 쓴다', () => {
    const s2 = [...salary, { effectiveFrom: '2026-12-25', netPay: 2_700_000, payday: 25, weekendAdjust: true }]
    const r2 = [...rules, { effectiveFrom: '2026-12-25', items: [{ accountId: 'living', amount: 2_700_000 }] }]
    const p = planCycles('2026-12-26', { start: '2026-11-25', end: '2026-12-24' }, s2, r2)
    expect(p[0].salary).toBe(2_700_000)
    expect(p[0].items).toEqual([{ accountId: 'living', amount: 2_700_000 }])
  })

  it('적용 시작일 기준 항목 찾기', () => {
    expect(entryAt(salary, '2026-01-01').netPay).toBe(2_500_000) // 시작 전이면 첫 항목
  })
})
