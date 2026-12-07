// PIN 저장·확인·끄기와 이번 실행에서 잠금이 풀렸는지(메모리에만, 앱을 새로 열면 다시 잠김)

import { useSyncExternalStore } from 'react'
import { db, getSettings } from '../db/db'
import { DEFAULT_AUTO_LOCK, hashPin, lockoutSeconds, makeSalt, PIN_ITERATIONS } from '../lib/pin'

let unlocked = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
export function setUnlocked(v: boolean): void {
  unlocked = v
  emit()
}
export function useUnlocked(): boolean {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => unlocked,
  )
}

export async function savePin(pin: string): Promise<void> {
  const s = await getSettings()
  const salt = makeSalt()
  await db.settings.update('app', {
    pinSalt: salt,
    pinIterations: PIN_ITERATIONS,
    pinHash: await hashPin(pin, salt, PIN_ITERATIONS),
    pinLength: pin.length,
    pinFailCount: 0,
    pinLockedUntil: undefined,
    autoLockMinutes: s.autoLockMinutes ?? DEFAULT_AUTO_LOCK,
  })
  setUnlocked(true)
}

export async function removePin(): Promise<void> {
  await db.settings.update('app', { pinHash: undefined, pinSalt: undefined, pinIterations: undefined, pinLength: undefined, pinFailCount: 0, pinLockedUntil: undefined })
}

export async function saveAutoLock(minutes: number): Promise<void> {
  await getSettings()
  await db.settings.update('app', { autoLockMinutes: minutes })
}

export type PinCheck = { ok: true } | { ok: false; waitUntil: string | null; failCount: number }

/** 맞으면 틀린 횟수를 지우고, 틀리면 횟수를 늘려 5번째부터 대기 시간을 건다. 대기 중에는 확인하지 않는다 */
export async function checkPin(pin: string, unlock = true): Promise<PinCheck> {
  const s = await getSettings()
  if (!s.pinHash || !s.pinSalt || !s.pinIterations) return { ok: true }
  const now = Date.now()
  if (s.pinLockedUntil && Date.parse(s.pinLockedUntil) > now) return { ok: false, waitUntil: s.pinLockedUntil, failCount: s.pinFailCount ?? 0 }
  if ((await hashPin(pin, s.pinSalt, s.pinIterations)) === s.pinHash) {
    await db.settings.update('app', { pinFailCount: 0, pinLockedUntil: undefined })
    if (unlock) setUnlocked(true)
    return { ok: true }
  }
  const failCount = (s.pinFailCount ?? 0) + 1
  const wait = lockoutSeconds(failCount)
  const waitUntil = wait > 0 ? new Date(now + wait * 1000).toISOString() : null
  await db.settings.update('app', { pinFailCount: failCount, pinLockedUntil: waitUntil ?? undefined })
  return { ok: false, waitUntil, failCount }
}
