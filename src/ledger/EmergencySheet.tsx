// 비상금 쓰기(간단 버전): 비상금 통장 → 입출금 통장

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Button, Field, MoneyInput, Notice, Select, Sheet, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Account } from '../db/types'
import { todayKST } from '../lib/date'
import { formatWon } from '../lib/money'
import { withdrawEmergency } from './actions'

export function EmergencySheet({
  toAccount,
  suggested,
  onClose,
  onDone,
}: {
  toAccount: Account
  suggested: number
  onClose: () => void
  onDone: () => void
}) {
  const sources = useLiveQuery(async () =>
    (await db.accounts.orderBy('order').toArray()).filter((a) => a.subtype === 'emergency' && a.status === 'active'),
  )
  const [fromId, setFromId] = useState<string | null>(null)
  const [amount, setAmount] = useState<number | null>(suggested > 0 ? suggested : null)
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!sources) return null
  const from = sources.find((a) => a.id === fromId) ?? sources[0]

  return (
    <Sheet title="비상금에서 가져오기" onClose={onClose}>
      {!from ? (
        <Notice items={['비상금 통장이 없어요. 금액을 줄여서 기록해 주세요.']} />
      ) : (
        <>
          {sources.length > 1 && (
            <Field label="꺼낼 비상금 통장">
              <Select value={from.id} onChange={setFromId} options={sources.map((a) => ({ value: a.id, label: a.name }))} />
            </Field>
          )}
          <p className="text-sm text-stone-600">
            {from.name} 잔액 {formatWon(from.balance)} → {toAccount.name}(으)로 옮겨요.
          </p>
          <Field label="옮길 금액">
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="사유 (선택)">
            <TextInput value={memo} onChange={setMemo} placeholder="예: 병원비" />
          </Field>
          {error && <Notice items={[error]} />}
          <Button
            disabled={!amount}
            onClick={() =>
              void withdrawEmergency(from.id, toAccount.id, amount ?? 0, todayKST(), memo.trim()).then((problem) => {
                if (problem) setError(problem)
                else onDone()
              })
            }
          >
            옮기기
          </Button>
          <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 옮겨 주세요.</p>
        </>
      )}
    </Sheet>
  )
}
