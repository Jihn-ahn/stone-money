// 주기 마감 카드: 끝난 주기의 남은 생활비 처리 [다음 달로 넘기기] / [저축형 통장으로 옮기기]

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Button, Card, Field, MoneyInput, Notice, Select, Sheet } from '../components/ui'
import { db } from '../db/db'
import type { Account, PayCycle } from '../db/types'
import { parseDate, type DateStr } from '../lib/date'
import { formatWon } from '../lib/money'
import { canReceiveLeftover, closeCycle, leftoversOf, nextCycleToClose, type Leftover } from './closing'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

function MoveSheet({ cycle, leftovers, targets, onClose }: { cycle: PayCycle; leftovers: Leftover[]; targets: Account[]; onClose: () => void }) {
  const [toId, setToId] = useState(targets[0]?.id ?? '')
  const [moves, setMoves] = useState<Record<string, number | null>>(() => Object.fromEntries(leftovers.map((l) => [l.account.id, l.amount])))
  const [error, setError] = useState<string | null>(null)
  const over = leftovers.filter((l) => (moves[l.account.id] ?? 0) > l.amount)
  const total = leftovers.reduce((s, l) => s + (moves[l.account.id] ?? 0), 0)

  return (
    <Sheet title="저축형 통장으로 옮기기" onClose={onClose}>
      {targets.length === 0 ? (
        <Notice items={['옮길 수 있는 저축형 통장(적금·투자·비상금)이 없어요. 다음 달로 넘겨 주세요.']} />
      ) : (
        <>
          <Field label="받을 통장">
            <Select value={toId} onChange={setToId} options={targets.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
          {leftovers
            .filter((l) => l.amount > 0)
            .map((l) => (
              <Field key={l.account.id} label={`${l.account.name}에서 (남은 돈 ${formatWon(l.amount)})`}>
                <MoneyInput value={moves[l.account.id] ?? null} onChange={(v) => setMoves((m) => ({ ...m, [l.account.id]: v }))} />
              </Field>
            ))}
          <Notice items={over.map((l) => `${l.account.name}에서는 최대 ${formatWon(l.amount)}까지 옮길 수 있어요.`)} />
          {error && <Notice items={[error]} />}
          <Button
            disabled={!toId || total === 0 || over.length > 0}
            onClick={() =>
              void closeCycle(cycle.id, toId, Object.fromEntries(leftovers.map((l) => [l.account.id, moves[l.account.id] ?? 0]))).then((p) => {
                if (p) setError(p)
                else onClose()
              })
            }
          >
            {formatWon(total)} 옮기고 마감하기
          </Button>
          <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 옮겨 주세요. 옮기지 않은 돈은 다음 달로 넘어가요.</p>
        </>
      )}
    </Sheet>
  )
}

export function ClosingCard({ today }: { today: DateStr }) {
  const [moving, setMoving] = useState(false)
  const data = useLiveQuery(async () => {
    const cycle = await nextCycleToClose(today)
    if (!cycle) return null
    const leftovers = await leftoversOf(cycle)
    const targets = (await db.accounts.orderBy('order').toArray()).filter(canReceiveLeftover)
    return { cycle, leftovers, targets }
  }, [today])
  if (!data) return null
  const { cycle, leftovers, targets } = data
  const total = leftovers.reduce((s, l) => s + l.amount, 0)

  return (
    <Card className="flex flex-col gap-3 border-2 border-emerald-300">
      <div>
        <h2 className="font-semibold">지난 주기가 끝났어요</h2>
        <p className="text-sm text-stone-500">
          {short(cycle.id)} ~ {short(cycle.endDate)} · 남은 돈을 어떻게 할까요?
        </p>
      </div>
      <ul className="flex flex-col gap-1">
        {leftovers.map((l) => (
          <li key={l.account.id} className="flex justify-between">
            <span>{l.account.name}</span>
            <span className="font-semibold">{formatWon(l.amount)}</span>
          </li>
        ))}
      </ul>
      {total === 0 ? (
        <Button onClick={() => void closeCycle(cycle.id, null, {})}>남은 돈이 없어요. 마감하기</Button>
      ) : (
        <div className="flex flex-col gap-2">
          <Button onClick={() => setMoving(true)}>저축형 통장으로 옮기기</Button>
          <Button variant="secondary" onClick={() => void closeCycle(cycle.id, null, {})}>
            다음 달로 넘기기
          </Button>
        </div>
      )}
      {moving && <MoveSheet cycle={cycle} leftovers={leftovers} targets={targets} onClose={() => setMoving(false)} />}
    </Card>
  )
}
