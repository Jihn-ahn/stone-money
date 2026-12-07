import { describe, expect, it } from 'vitest'
import { hashPin, lockoutSeconds, makeSalt, pinFormatProblem, shouldAutoLock } from './pin'

describe('PIN 형식', () => {
  it('4~6자리 숫자만', () => {
    expect(pinFormatProblem('1234')).toBeNull()
    expect(pinFormatProblem('123456')).toBeNull()
    expect(pinFormatProblem('123')).toBe('4~6자리로 입력해 주세요.')
    expect(pinFormatProblem('1234567')).toBe('4~6자리로 입력해 주세요.')
    expect(pinFormatProblem('12a4')).toBe('숫자만 입력해 주세요.')
  })
})

describe('PIN 해시', () => {
  it('같은 PIN·솔트면 같은 값, 다르면 다른 값', async () => {
    const salt = makeSalt()
    const a = await hashPin('1234', salt, 1000)
    expect(await hashPin('1234', salt, 1000)).toBe(a)
    expect(await hashPin('1235', salt, 1000)).not.toBe(a)
    expect(await hashPin('1234', makeSalt(), 1000)).not.toBe(a)
    expect(a).toHaveLength(44) // 32바이트 base64
  })

  it('솔트는 16바이트', () => {
    expect(atob(makeSalt())).toHaveLength(16)
  })
})

describe('틀렸을 때 대기 시간', () => {
  it('4번까지는 0, 5번 30초, 이후 두 배', () => {
    expect(lockoutSeconds(4)).toBe(0)
    expect(lockoutSeconds(5)).toBe(30)
    expect(lockoutSeconds(6)).toBe(60)
    expect(lockoutSeconds(7)).toBe(120)
  })
})

describe('자동 잠금', () => {
  it('백그라운드에 N분 이상 있었을 때만', () => {
    expect(shouldAutoLock(0, 5 * 60_000, 5)).toBe(true)
    expect(shouldAutoLock(0, 5 * 60_000 - 1, 5)).toBe(false)
    expect(shouldAutoLock(null, 10 ** 9, 5)).toBe(false)
    expect(shouldAutoLock(0, 10 ** 9, 0)).toBe(false)
  })
})
