// PIN 잠금 화면: PIN이 켜져 있으면 앱을 열 때, 그리고 백그라운드에 N분 있다 돌아오면 잠근다

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { db } from '../db/db'
import { shouldAutoLock } from '../lib/pin'
import { RESET_PHRASE, resetPhraseOk } from '../lib/settings'
import { checkPin, setUnlocked, useUnlocked } from '../settings/pin'
import { resetAllData } from '../settings/actions'
import { Button, Field, Notice, Sheet, TextInput } from './ui'

export default function PinGate({ children }: { children: ReactNode }) {
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null)
  const unlocked = useUnlocked()
  const hiddenAt = useRef<number | null>(null)
  const minutes = settings?.autoLockMinutes ?? 0
  const hasPin = !!settings?.pinHash

  useEffect(() => {
    if (!hasPin) return
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else {
        if (shouldAutoLock(hiddenAt.current, Date.now(), minutes)) setUnlocked(false)
        hiddenAt.current = null
      }
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [hasPin, minutes])

  if (settings === undefined) return null
  if (hasPin && !unlocked) return <LockScreen pinLength={settings?.pinLength ?? 6} lockedUntil={settings?.pinLockedUntil ?? null} />
  return children
}

function LockScreen({ pinLength, lockedUntil }: { pinLength: number; lockedUntil: string | null }) {
  const [pin, setPin] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [forgot, setForgot] = useState(false)
  const wait = lockedUntil ? Math.max(0, Math.ceil((Date.parse(lockedUntil) - now) / 1000)) : 0

  useEffect(() => {
    if (wait <= 0) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [wait])

  const submit = async (value: string) => {
    if (busy || wait > 0 || value.length < 4) return
    setBusy(true)
    const r = await checkPin(value)
    setBusy(false)
    setNow(Date.now())
    if (r.ok) return
    setPin('')
    setMessage(r.waitUntil ? null : `PIN이 맞지 않아요. (${r.failCount}번 틀림, 5번부터는 잠시 기다려야 해요)`)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6">
      <h1 className="text-2xl font-bold">조각돈</h1>
      <p className="text-stone-600">PIN을 입력해 주세요</p>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        maxLength={6}
        aria-label="PIN"
        value={pin}
        disabled={wait > 0}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
          setPin(v)
          setMessage(null)
          if (v.length === pinLength) void submit(v)
        }}
        onKeyDown={(e) => e.key === 'Enter' && void submit(pin)}
        className="min-h-14 w-48 rounded-xl border border-stone-300 bg-white text-center text-2xl tracking-[0.5em] disabled:opacity-50"
      />
      {wait > 0 && <p className="text-amber-800" role="status">{wait}초 뒤에 다시 시도할 수 있어요.</p>}
      {message && <p className="text-red-700" role="alert">{message}</p>}
      <Button className="w-48" disabled={busy || wait > 0 || pin.length < 4} onClick={() => void submit(pin)}>
        {busy ? '확인 중…' : '확인'}
      </Button>
      <Button variant="ghost" onClick={() => setForgot(true)}>
        PIN을 잊었어요
      </Button>
      {forgot && <ForgotSheet onClose={() => setForgot(false)} />}
    </main>
  )
}

function ForgotSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [phrase, setPhrase] = useState('')
  return (
    <Sheet title="PIN을 잊었을 때" onClose={onClose}>
      <p className="text-sm text-stone-700">
        PIN은 이 기기에만 저장돼서 되찾을 방법이 없어요. 모든 데이터를 지우고 처음부터 시작해야 해요.
      </p>
      <Notice tone="info" items={['백업 파일이 있다면, 처음 화면을 마친 뒤 설정 > 백업·복원에서 되살릴 수 있어요.']} />
      <Field label={`지우려면 '${RESET_PHRASE}'라고 입력해 주세요`}>
        <TextInput value={phrase} onChange={setPhrase} placeholder={RESET_PHRASE} />
      </Field>
      <Button
        variant="danger"
        disabled={!resetPhraseOk(phrase)}
        onClick={() =>
          void resetAllData().then(() => {
            setUnlocked(false)
            navigate('/onboarding/1', { replace: true })
          })
        }
      >
        모든 데이터 지우고 처음부터 시작
      </Button>
    </Sheet>
  )
}
