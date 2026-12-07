// 날짜 유틸: 앱의 모든 날짜는 한국 시간 기준 'YYYY-MM-DD' 문자열이다.
// 내부 계산은 UTC 자정 기준 Date로만 해서, 기기 시간대 때문에 하루가 밀리지 않게 한다.

export type DateStr = string

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000 // 한국은 서머타임이 없어 항상 UTC+9

const pad = (n: number) => String(n).padStart(2, '0')

function format(t: Date): DateStr {
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

function toUtcMs(s: DateStr): number {
  const { year, month, day } = parseDate(s)
  return Date.UTC(year, month - 1, day)
}

export function parseDate(s: DateStr): { year: number; month: number; day: number } {
  const [year, month, day] = s.split('-').map(Number)
  return { year, month, day }
}

/** 연·월·일로 날짜 문자열을 만든다. (넘치는 일수는 다음 달로 넘어간다) */
export function makeDate(year: number, month: number, day: number): DateStr {
  return format(new Date(Date.UTC(year, month - 1, day)))
}

/** 지금 한국 날짜 */
export function todayKST(now: Date = new Date()): DateStr {
  return format(new Date(now.getTime() + KST_OFFSET_MS))
}

export function addDays(s: DateStr, days: number): DateStr {
  return format(new Date(toUtcMs(s) + days * DAY_MS))
}

/** a − b 일수 */
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS)
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** 0 = 일요일 … 6 = 토요일 */
export function dayOfWeek(s: DateStr): number {
  return new Date(toUtcMs(s)).getUTCDay()
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/** '2027-03-07' → '2027년 3월' */
export function yearMonthLabel(s: DateStr): string {
  const { year, month } = parseDate(s)
  return `${year}년 ${month}월`
}
