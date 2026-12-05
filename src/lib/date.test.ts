import { describe, expect, it } from 'vitest'
import { addDays, addMonths, dayOfWeek, daysInMonth, diffDays, makeDate, todayKST } from './date'

describe('날짜 유틸', () => {
  it('한국 시간 기준으로 오늘 날짜를 만든다 (UTC 밤 = 한국 다음 날 아침)', () => {
    expect(todayKST(new Date('2026-12-04T15:30:00Z'))).toBe('2026-12-05')
    expect(todayKST(new Date('2026-12-04T14:59:59Z'))).toBe('2026-12-04')
  })

  it('연말을 넘어 날짜를 더하고 뺀다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('두 날짜 사이 일수를 센다', () => {
    expect(diffDays('2027-01-24', '2026-12-25')).toBe(30)
    expect(diffDays('2026-03-01', '2026-02-01')).toBe(28)
  })

  it('달의 일수와 요일', () => {
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 4)).toBe(30)
    expect(dayOfWeek('2026-12-05')).toBe(6) // 토요일
    expect(dayOfWeek('2026-01-01')).toBe(4) // 목요일
  })

  it('달 더하기는 연도를 넘긴다', () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths(2026, 1, -2)).toEqual({ year: 2025, month: 11 })
    expect(makeDate(2026, 2, 30)).toBe('2026-03-02')
  })
})
