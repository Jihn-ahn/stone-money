import { describe, expect, it } from 'vitest'
import { buildIcs, nextMonthlyDate, nextYearlyDate } from './ics'

const base = {
  today: '2026-12-07',
  now: new Date('2026-12-07T01:02:03.456Z'),
  payday: 25,
  fixed: [{ id: 'rent', name: '월세', dueDay: 1 }],
  annual: [{ id: 'car', name: '자동차보험', dueMonth: 3 }],
  maturities: [
    { id: 's', name: '적금 통장', date: '2027-06-30' },
    { id: 'old', name: '지난 예금', date: '2026-01-01' },
  ],
}

describe('다음 날짜', () => {
  it('매달 n일: 이번 달이 지났으면 다음 달', () => {
    expect(nextMonthlyDate('2026-12-07', 25)).toBe('2026-12-25')
    expect(nextMonthlyDate('2026-12-07', 1)).toBe('2027-01-01')
  })
  it('29~31일은 말일', () => {
    expect(nextMonthlyDate('2027-02-10', 31)).toBe('2027-02-28')
  })
  it('매년 n월 1일', () => {
    expect(nextYearlyDate('2026-12-07', 3)).toBe('2027-03-01')
    expect(nextYearlyDate('2026-02-07', 3)).toBe('2026-03-01')
  })
})

describe('캘린더 파일', () => {
  const ics = buildIcs(base)
  const unfolded = ics.replace(/\r\n /g, '')
  it('줄바꿈은 CRLF, 처음과 끝', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
  it('월급일 매달 반복 + 오전 9시 알림', () => {
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20261225\r\nSUMMARY:조각돈 월급날\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=25')
    expect(unfolded).toContain('TRIGGER:PT9H')
    expect(unfolded).toContain('DTSTAMP:20261207T010203Z')
  })
  it('월급일 29~31일은 매달 말일 규칙', () => {
    expect(buildIcs({ ...base, payday: 31 })).toContain('BYMONTHDAY=-1')
  })
  it('고정비 매달, 연간 지출 매년, 지나지 않은 만기일만', () => {
    expect(unfolded).toContain('SUMMARY:월세 납부일\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1')
    expect(unfolded).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1')
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20270630')
    expect(unfolded).not.toContain('지난 예금')
  })
  it('75바이트가 넘는 줄은 접는다', () => {
    const long = buildIcs({ ...base, fixed: [{ id: 'x', name: '아주아주아주아주긴이름의고정비항목입니다정말로길어요', dueDay: 5 }] })
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
})
