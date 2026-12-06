// 캘린더(.ics) 파일 만들기: 월급일(매달), 고정비 납부일(매달), 연간 지출(매년), 적금·예금 만기일(1회). 당일 오전 9시 알림

import { daysInMonth, makeDate, parseDate, type DateStr } from './date'

export interface IcsInput {
  today: DateStr
  /** UTC 시각 'YYYYMMDDTHHMMSSZ' 계산용 */
  now: Date
  payday: number
  fixed: { id: string; name: string; dueDay: number }[]
  annual: { id: string; name: string; dueMonth: number }[]
  maturities: { id: string; name: string; date: DateStr }[]
}

const compact = (d: DateStr) => d.replaceAll('-', '')
const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/** 한 줄이 75바이트를 넘으면 접는다 (한글은 3바이트) */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74 // 이어지는 줄은 맨 앞 공백 1바이트
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur)
      cur = ch
    } else cur += ch
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** 매달 day일(29~31일은 '매달 말일') 중 today 이후 첫 날짜 */
export function nextMonthlyDate(today: DateStr, day: number): DateStr {
  const t = parseDate(today)
  for (let i = 0; i < 2; i++) {
    const y = t.month + i > 12 ? t.year + 1 : t.year
    const m = ((t.month - 1 + i) % 12) + 1
    const d = makeDate(y, m, day >= 29 ? daysInMonth(y, m) : day)
    if (d >= today) return d
  }
  return today
}

/** 매년 month월 1일 중 today 이후 첫 날짜 */
export function nextYearlyDate(today: DateStr, month: number): DateStr {
  const t = parseDate(today)
  const thisYear = makeDate(t.year, month, 1)
  return thisYear >= today ? thisYear : makeDate(t.year + 1, month, 1)
}

const monthlyRule = (day: number) => `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day >= 29 ? -1 : day}`

function event(uid: string, stamp: string, start: DateStr, summary: string, rule: string | null, alarm: string): string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}@jogakdon`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(start)}`,
    `SUMMARY:${escapeText(summary)}`,
    ...(rule ? [rule] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(alarm)}`,
    'TRIGGER:PT9H', // 하루 종일 일정의 시작(0시)에서 9시간 뒤 = 오전 9시
    'END:VALARM',
    'END:VEVENT',
  ]
}

export function buildIcs(i: IcsInput): string {
  const stamp = i.now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//jogakdon//KO',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:조각돈',
    ...event('payday', stamp, nextMonthlyDate(i.today, i.payday), '조각돈 월급날', monthlyRule(i.payday), '월급날이에요. 조각돈에서 통장별로 나눠 주세요.'),
  ]
  for (const f of i.fixed) {
    lines.push(...event(`fixed-${f.id}`, stamp, nextMonthlyDate(i.today, f.dueDay), `${f.name} 납부일`, monthlyRule(f.dueDay), `${f.name} 납부일이에요.`))
  }
  for (const a of i.annual) {
    lines.push(...event(`annual-${a.id}`, stamp, nextYearlyDate(i.today, a.dueMonth), `${a.name} 납부월`, `RRULE:FREQ=YEARLY;BYMONTH=${a.dueMonth};BYMONTHDAY=1`, `이번 달은 ${a.name}을(를) 내는 달이에요.`))
  }
  for (const m of i.maturities) {
    if (m.date >= i.today) lines.push(...event(`maturity-${m.id}`, stamp, m.date, `${m.name} 만기일`, null, `${m.name} 만기일이에요. 조각돈에서 만기 후 옮기기를 해 주세요.`))
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
