// 금액은 모두 정수(원). 표시용 포맷과 단위 올림/내림.

/** unit 단위로 내림 (예: 1,000원 단위) */
export function floorTo(amount: number, unit: number): number {
  return Math.floor(amount / unit) * unit
}

/** unit 단위로 올림 */
export function ceilTo(amount: number, unit: number): number {
  return Math.ceil(amount / unit) * unit
}

/** 1234567 → "1,234,567" */
export function withCommas(amount: number): string {
  const sign = amount < 0 ? '-' : ''
  return sign + String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** 1234567 → "1,234,567원" */
export function formatWon(amount: number): string {
  return `${withCommas(amount)}원`
}

/** 읽기 쉬운 표기: 1,200,000 → "120만 원", 1,234,000 → "123만 4,000원", 150,000,000 → "1억 5,000만 원" */
export function toKoreanUnit(amount: number): string {
  if (amount === 0) return '0원'
  const sign = amount < 0 ? '-' : ''
  let rest = Math.abs(amount)
  const eok = Math.floor(rest / 100_000_000)
  rest %= 100_000_000
  const man = Math.floor(rest / 10_000)
  const won = rest % 10_000
  const parts: string[] = []
  if (eok) parts.push(`${withCommas(eok)}억`)
  if (man) parts.push(`${withCommas(man)}만`)
  if (won) return sign + [...parts, `${withCommas(won)}원`].join(' ')
  return `${sign}${parts.join(' ')} 원`
}

/** 비율 보조 표기용: 소수점 첫째 자리에서 반올림한 정수 % (전체가 0이면 0) */
export function percentOf(amount: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((amount * 100) / total)
}
