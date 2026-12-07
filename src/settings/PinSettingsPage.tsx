// 설정 > PIN 잠금: 켜기(두 번 입력), 바꾸기·끄기(지금 PIN 확인), 자동 잠금 시간

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Field, Notice, Select } from '../components/ui'
import { db } from '../db/db'
import { AUTO_LOCK_OPTIONS, DEFAULT_AUTO_LOCK, pinFormatProblem } from '../lib/pin'
import { checkPin, removePin, saveAutoLock, savePin } from './pin'

function PinInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-lg tracking-[0.3em]"
      />
    </Field>
  )
}

/** 새 PIN 두 번 입력 → 저장. current가 있으면 지금 PIN부터 확인 */
function NewPinForm({ needCurrent, submitLabel, onDone }: { needCurrent: boolean; submitLabel: string; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const problem = pinFormatProblem(pin) ?? (again && again !== pin ? '두 번 입력한 PIN이 달라요.' : null)
  const save = async () => {
    if (needCurrent) {
      const r = await checkPin(current, false)
      if (!r.ok) return setError(r.waitUntil ? '여러 번 틀려서 잠시 뒤에 다시 해 주세요.' : '지금 PIN이 맞지 않아요.')
    }
    await savePin(pin)
    onDone()
  }
  return (
    <Card className="flex flex-col gap-3">
      {needCurrent && <PinInput label="지금 PIN" value={current} onChange={setCurrent} />}
      <PinInput label="새 PIN (숫자 4~6자리)" value={pin} onChange={setPin} />
      <PinInput label="한 번 더 입력" value={again} onChange={setAgain} />
      {pin.length > 0 && problem && <p className="text-sm text-red-700">{problem}</p>}
      {error && <Notice items={[error]} />}
      <Button disabled={!!problem || again !== pin || (needCurrent && current.length < 4)} onClick={() => void save()}>
        {submitLabel}
      </Button>
    </Card>
  )
}

function TurnOffForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [error, setError] = useState<string | null>(null)
  const off = async () => {
    const r = await checkPin(current, false)
    if (!r.ok) return setError(r.waitUntil ? '여러 번 틀려서 잠시 뒤에 다시 해 주세요.' : '지금 PIN이 맞지 않아요.')
    await removePin()
    onDone()
  }
  return (
    <Card className="flex flex-col gap-3">
      <PinInput label="지금 PIN" value={current} onChange={setCurrent} />
      {error && <Notice items={[error]} />}
      <Button variant="danger" disabled={current.length < 4} onClick={() => void off()}>
        PIN 잠금 끄기
      </Button>
    </Card>
  )
}

export default function PinSettingsPage() {
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null)
  const [mode, setMode] = useState<'change' | 'off' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  if (settings === undefined) return null
  const hasPin = !!settings?.pinHash
  const finish = (msg: string) => {
    setMode(null)
    setDone(msg)
  }

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">PIN 잠금</h1>
      <Notice
        tone="info"
        items={['다른 사람이 내 휴대폰으로 잠깐 보는 것을 막는 가벼운 잠금이에요. 데이터 자체를 암호화하지는 않아요.', 'PIN을 잊으면 데이터를 모두 지우고 다시 시작해야 해요. 백업을 꼭 해 두세요.']}
      />
      {done && <p className="text-emerald-800" role="status">{done}</p>}

      {!hasPin && <NewPinForm needCurrent={false} submitLabel="PIN 켜기" onDone={() => finish('PIN 잠금을 켰어요. 다음에 앱을 열 때부터 PIN을 물어봐요.')} />}

      {hasPin && (
        <>
          <Card className="flex flex-col gap-2">
            <p className="flex justify-between">
              <span>PIN 잠금</span>
              <span className="font-semibold text-emerald-800">켜짐</span>
            </p>
            <Field label="자동 잠금" hint="앱을 닫거나 다른 앱으로 갔다가 이 시간이 지나 돌아오면 다시 잠가요.">
              <Select
                value={settings?.autoLockMinutes ?? DEFAULT_AUTO_LOCK}
                onChange={(v) => void saveAutoLock(v)}
                options={[...AUTO_LOCK_OPTIONS.map((m) => ({ value: m, label: `${m}분 뒤` })), { value: 0, label: '자동으로 잠그지 않기' }]}
              />
            </Field>
          </Card>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mode === 'change' ? 'primary' : 'secondary'} pressed={mode === 'change'} onClick={() => setMode(mode === 'change' ? null : 'change')}>
              PIN 바꾸기
            </Button>
            <Button variant={mode === 'off' ? 'primary' : 'secondary'} pressed={mode === 'off'} onClick={() => setMode(mode === 'off' ? null : 'off')}>
              PIN 끄기
            </Button>
          </div>
          {mode === 'change' && <NewPinForm needCurrent submitLabel="새 PIN 저장" onDone={() => finish('PIN을 바꿨어요.')} />}
          {mode === 'off' && <TurnOffForm onDone={() => finish('PIN 잠금을 껐어요.')} />}
        </>
      )}
    </>
  )
}
