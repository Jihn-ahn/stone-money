// PIN 잠금: 형식 검사, PBKDF2-SHA256 해시(Web Crypto), 틀린 횟수에 따른 대기 시간, 자동 잠금 판정

/** 저사양 휴대폰에서도 1초 안쪽. 해시와 함께 저장하므로 나중에 바꿀 수 있다 */
export const PIN_ITERATIONS = 100_000
export const AUTO_LOCK_OPTIONS = [1, 5, 15, 30] as const
export const DEFAULT_AUTO_LOCK = 5

/** 4~6자리 숫자인지. 문제가 있으면 안내 문장 */
export function pinFormatProblem(pin: string): string | null {
  if (!/^\d*$/.test(pin)) return '숫자만 입력해 주세요.'
  if (pin.length < 4 || pin.length > 6) return '4~6자리로 입력해 주세요.'
  return null
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** 기기별 무작위 솔트 16바이트 (base64) */
export function makeSalt(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)))
}

/** PBKDF2-SHA256으로 256비트 해시 (base64) */
export async function hashPin(pin: string, salt: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations }, key, 256)
  return toBase64(new Uint8Array(bits))
}

/** 5번 틀리면 30초, 그 뒤로 틀릴 때마다 두 배 (6번 60초, 7번 120초 …). 그 전에는 0 */
export function lockoutSeconds(failCount: number): number {
  if (failCount < 5) return 0
  return 30 * 2 ** Math.min(failCount - 5, 10)
}

/** 백그라운드에 있던 시간이 자동 잠금 시간 이상이면 잠근다. minutes가 0이면 자동 잠금 안 함 */
export function shouldAutoLock(hiddenAtMs: number | null, nowMs: number, minutes: number): boolean {
  if (hiddenAtMs === null || minutes <= 0) return false
  return nowMs - hiddenAtMs >= minutes * 60_000
}
