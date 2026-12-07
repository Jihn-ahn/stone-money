// 만기 후 옮기기: 수령액 확인(세전 추정 기본값) → 받을 통장별 금액(합계 일치) → 연결 목표 옮기기/지우기 → 원래 통장은 '만기 완료'

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, Card, Field, MoneyInput, Notice, Select } from '../components/ui'
import { db } from '../db/db'
import type { Account, Goal } from '../db/types'
import { todayKST } from '../lib/date'
import { splitProblem } from '../lib/income'
import { formatWon, withCommas } from '../lib/money'
import { maturedEstimate } from '../lib/savings'
import { moveMatured } from './actions'

export default function MaturePage() {
  const { id = '' } = useParams()
  const data = useLiveQuery(async () => {
    const account = await db.accounts.get(id)
    if (!account) return null
    const targets = (await db.accounts.orderBy('order').toArray()).filter((a) => a.id !== id && a.status === 'active' && a.subtype !== 'debt' && a.subtype !== 'fixed')
    const rule = await db.allocationRules.orderBy('effectiveFrom').last()
    const monthly = rule?.items.find((i) => i.accountId === id)?.amount ?? 0
    const goals = (await db.goals.orderBy('priority').toArray()).filter((g) => g.accountId === id)
    return { account, targets, monthly, goals }
  }, [id])
  if (data === undefined) return null
  if (data === null) return <p className="rounded-2xl bg-white p-4">통장을 찾을 수 없어요.</p>
  if (data.account.status !== 'active') return <p className="rounded-2xl bg-white p-4">이미 만기 처리한 통장이에요.</p>
  return <MatureForm key={id} {...data} />
}

function MatureForm({ account, targets, monthly, goals }: { account: Account; targets: Account[]; monthly: number; goals: Goal[] }) {
  const navigate = useNavigate()
  const estimate = maturedEstimate(account.subtype, account.balance, monthly, account.rate)
  const [received, setReceived] = useState<number | null>(estimate)
  const [splits, setSplits] = useState<Record<string, number | null>>(targets[0] ? { [targets[0].id]: estimate } : {})
  const savingTargets = targets.filter((a) => a.kind === 'saving')
  const [goalTo, setGoalTo] = useState(savingTargets[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const total = received ?? 0
  const problem = total > 0 ? splitProblem(total, splits) : '받은 금액을 입력해 주세요.'
  const left = total - Object.values(splits).reduce<number>((s, v) => s + (v ?? 0), 0)

  const save = async () => {
    const p = await moveMatured(
      account.id,
      total,
      Object.fromEntries(Object.entries(splits).map(([k, v]) => [k, v ?? 0])),
      goals.length ? goalTo || null : null,
      todayKST(),
    )
    if (p) setError(p)
    else navigate('/goals')
  }

  return (
    <>
      <Link to={`/accounts/${account.id}`} className="text-emerald-800">
        ← {account.name}
      </Link>
      <h1 className="text-2xl font-bold">만기 후 옮기기</h1>

      <Card className="flex flex-col gap-2">
        <Field label="받은 금액" hint="은행에서 실제로 받은 금액(세금을 뗀 뒤)으로 고쳐 주세요.">
          <MoneyInput value={received} onChange={setReceived} />
        </Field>
        <p className="text-sm text-stone-500">
          앱 잔액 {formatWon(account.balance)}
          {estimate !== account.balance ? ` · 세전 예상 ${formatWon(estimate)}` : ''}
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">어느 통장으로 옮길까요?</p>
        {targets.map((a) => (
          <div key={a.id} className="flex flex-col gap-1">
            <Field label={`${a.name} (지금 ${withCommas(a.balance)}원)`}>
              <MoneyInput value={splits[a.id] ?? null} onChange={(v) => setSplits((prev) => ({ ...prev, [a.id]: v }))} />
            </Field>
            {left > 0 && (
              <Button variant="ghost" className="self-start" onClick={() => setSplits((prev) => ({ ...prev, [a.id]: (prev[a.id] ?? 0) + left }))}>
                남은 {withCommas(left)}원 여기로<span className="sr-only"> ({a.name})</span>
              </Button>
            )}
          </div>
        ))}
        {problem && <p className="text-sm text-red-700">{problem}</p>}
      </Card>

      {goals.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">연결된 목표 {goals.length}개({goals.map((g) => g.name).join(', ')})</p>
          <Field label="목표를 어디로 옮길까요?">
            <Select
              value={goalTo}
              onChange={setGoalTo}
              options={[...savingTargets.map((a) => ({ value: a.id, label: `${a.name}(으)로 옮기기` })), { value: '', label: '목표 지우기 (다 모았어요)' }]}
            />
          </Field>
        </Card>
      )}

      {monthly > 0 && <Notice tone="info" items={[`매달 넣던 ${formatWon(monthly)}은 다음 월급부터 생활비 통장으로 가요. 분배 설정에서 바꿀 수 있어요.`]} />}
      {error && <Notice items={[error]} />}
      <Button className="w-full" disabled={problem !== null} onClick={() => void save()}>
        옮기고 만기 완료하기
      </Button>
      <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 옮겨 주세요. {account.name}은 '만기 완료'로 보관돼요.</p>
    </>
  )
}
