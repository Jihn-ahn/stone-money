import { describe, expect, it } from 'vitest'
import { ceilTo, floorTo, formatWon, percentOf, toKoreanUnit } from './money'

describe('금액 표시', () => {
  it('천 단위 콤마', () => {
    expect(formatWon(1234567)).toBe('1,234,567원')
    expect(formatWon(0)).toBe('0원')
    expect(formatWon(-12000)).toBe('-12,000원')
  })

  it('읽기 쉬운 표기', () => {
    expect(toKoreanUnit(1_200_000)).toBe('120만 원')
    expect(toKoreanUnit(1_234_000)).toBe('123만 4,000원')
    expect(toKoreanUnit(150_000_000)).toBe('1억 5,000만 원')
    expect(toKoreanUnit(5_000)).toBe('5,000원')
    expect(toKoreanUnit(0)).toBe('0원')
  })

  it('비율 보조 표기는 반올림한 정수 %', () => {
    expect(percentOf(500_000, 2_500_000)).toBe(20)
    expect(percentOf(333_333, 1_000_000)).toBe(33)
    expect(percentOf(335_000, 1_000_000)).toBe(34) // 33.5 → 34
    expect(percentOf(100, 0)).toBe(0)
  })

  it('단위 올림/내림', () => {
    expect(floorTo(123_456, 1000)).toBe(123_000)
    expect(ceilTo(123_001, 1000)).toBe(124_000)
    expect(ceilTo(123_000, 1000)).toBe(123_000)
  })
})
