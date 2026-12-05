import { describe, expect, it } from 'vitest'
import {
  cycleContaining,
  cycleLength,
  cycleStartingOn,
  daysLeftInCycle,
  nextPaydayAfter,
  paydayIn,
  previewPaydayChange,
} from './payCycle'

const rule = (payday: number, weekendAdjust = true) => ({ payday, weekendAdjust })

describe('그 달의 월급일', () => {
  it('월급일 31일은 그 달 말일로 본다', () => {
    expect(paydayIn(2026, 4, rule(31))).toBe('2026-04-30') // 목요일
    expect(paydayIn(2028, 2, rule(31, false))).toBe('2028-02-29') // 윤년
  })

  it('2월: 말일이 토요일이면 주말 보정으로 금요일', () => {
    expect(paydayIn(2026, 2, rule(31, false))).toBe('2026-02-28')
    expect(paydayIn(2026, 2, rule(31))).toBe('2026-02-27')
  })

  it('일요일 월급일은 직전 금요일로, 보정을 끄면 그대로', () => {
    expect(paydayIn(2026, 1, rule(25))).toBe('2026-01-23')
    expect(paydayIn(2026, 1, rule(25, false))).toBe('2026-01-25')
  })

  it('1일이 일요일이면 전달 금요일로 넘어간다', () => {
    expect(paydayIn(2026, 2, rule(1))).toBe('2026-01-30')
  })
})

describe('급여 주기', () => {
  it('연말을 넘어가는 주기', () => {
    const c = cycleContaining('2027-01-10', rule(25))
    expect(c).toEqual({ start: '2026-12-25', end: '2027-01-24' })
    expect(cycleLength(c)).toBe(31)
  })

  it('월급일 31일 주기는 2월 말에 끝난다', () => {
    expect(cycleContaining('2026-02-10', rule(31, false))).toEqual({ start: '2026-01-31', end: '2026-02-27' })
    expect(cycleContaining('2026-03-01', rule(31, false))).toEqual({ start: '2026-02-28', end: '2026-03-30' })
  })

  it('주말 보정으로 월급일이 앞당겨지면 주기 경계도 앞당겨진다', () => {
    // 2026-02-01(일) → 01-30(금), 2026-03-01(일) → 02-27(금)
    expect(cycleContaining('2026-01-31', rule(1))).toEqual({ start: '2026-01-30', end: '2026-02-26' })
    expect(cycleContaining('2026-01-29', rule(1))).toEqual({ start: '2026-01-01', end: '2026-01-29' })
  })

  it('월급일 당일은 새 주기의 첫날이다', () => {
    expect(cycleContaining('2026-12-25', rule(25)).start).toBe('2026-12-25')
    expect(cycleContaining('2026-12-24', rule(25)).end).toBe('2026-12-24')
  })

  it('이전 주기 다음 날부터 다음 주기를 만든다', () => {
    expect(cycleStartingOn('2026-12-25', rule(25))).toEqual({ start: '2026-12-25', end: '2027-01-24' })
    expect(nextPaydayAfter('2026-12-25', rule(25))).toBe('2027-01-25')
  })

  it('남은 일수는 오늘을 포함한다', () => {
    const c = { start: '2026-11-25', end: '2026-12-24' }
    expect(daysLeftInCycle('2026-12-05', c)).toBe(20)
    expect(daysLeftInCycle('2026-12-24', c)).toBe(1)
  })
})

describe('월급일 변경', () => {
  const current = { start: '2026-11-25', end: '2026-12-24' } // 30일

  it('앞당기면 이번 주기가 짧아진다', () => {
    const p = previewPaydayChange(current, '2026-12-05', rule(10))
    expect(p.cycle).toEqual({ start: '2026-11-25', end: '2026-12-09' })
    expect(p.nextStart).toBe('2026-12-10')
    expect(p.oldLength).toBe(30)
    expect(p.newLength).toBe(15)
    expect(p.deltaDays).toBe(-15)
  })

  it('이미 지난 날로 바꾸면 다음 달 새 월급일까지 길어진다', () => {
    const p = previewPaydayChange(current, '2026-12-05', rule(1))
    expect(p.nextStart).toBe('2027-01-01')
    expect(p.cycle.end).toBe('2026-12-31')
    expect(p.deltaDays).toBe(7)
  })

  it('새 월급일이 오늘이면 오늘부터 새 주기', () => {
    const p = previewPaydayChange(current, '2026-12-07', rule(7))
    expect(p.nextStart).toBe('2026-12-07')
    expect(p.cycle.end).toBe('2026-12-06')
  })

  it('변경 후 다음 주기부터 새 월급일이 적용된다', () => {
    const p = previewPaydayChange(current, '2026-12-05', rule(10))
    expect(cycleStartingOn(p.nextStart, rule(10))).toEqual({ start: '2026-12-10', end: '2027-01-07' })
  })
})
