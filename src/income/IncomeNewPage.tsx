// 수입 추가(성과급·부수입·용돈 등 일회성): 금액·날짜·메모 → 통장별 금액(합계 일치) + 빠른 버튼 3개

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Card, DateInput, Field, MoneyInput, Notice, Select, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Account } from '../db/types'
import { todayKST, type DateStr } from '../lib/date'
import { splitByGoals, splitByRatio, splitProblem } from '../lib/income'
import { withCommas } from '../lib/money'
import { useGoalPlan } from '../goals/useGoalPlan'
import { addExtraIncome } from './actions'

export default function IncomeNewPage() {
  const today = todayKST()
  const accounts = useLiveQuery(async () =>
    (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && a.subtype !== 'debt' && a.subtype !== 'fixed'),
  )
  const ctx = useGoalPlan(today)
  if (!accounts || ctx === undefined) return null
  const living = accounts.find((a) => a.subtype === 'living')
  if (!living) return <p className="rounded-2xl bg-white p-4">생활비 통장이 없어요.</p>
  return <IncomeForm accounts={accounts} livingId={living.id} today={today} ruleAmounts={ctx?.ruleAmounts ?? {}} goals={ctx?.plan.views ?? []} />
}

function IncomeForm({
  accounts,
  livingId,
  today,
  ruleAmounts,
  goals,
}: {
  accounts: Account[]
  livingId: string
  today: DateStr
  ruleAmounts: Record<string, number>
  goals: { goal: { accountId: string; type: string }; target: number; current: number; isDeposit: boolean }[]
}) {
  const navigate = useNavigate()
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState<DateStr>(today)
  const [memo, setMemo] = useState('')
  const [splits, setSplits] = useState<Record<string, number | null>>({})
  const [oneId, setOneId] = useState(livingId)
  const [error, setError] = useState<string | null>(null)
  const total = amount ?? 0
  const ids = new Set(accounts.map((a) => a.id))
  const problem = total > 0 ? splitProblem(total, splits) : '금액을 입력해 주세요.'
  const fill = (r: Record<string, number>) => setSplits(Object.fromEntries(accounts.map((a) => [a.id, r[a.id] ?? 0])))

  const quick = [
    {
      label: '평소 월급 나누는 비율 그대로',
      run: () => fill(splitByRatio(total, accounts.map((a) => ({ accountId: a.id, amount: ruleAmounts[a.id] ?? 0 })), livingId)),
    },
    { label: '전부 한 통장에', run: () => fill({ [oneId]: total }) },
    {
      label: '목표 우선순위대로',
      run: () =>
        fill(
          splitByGoals(
            total,
            goals.filter((v) => v.goal.type !== 'debt' && !v.isDeposit && ids.has(v.goal.accountId)).map((v) => ({ accountId: v.goal.accountId, remaining: v.target - v.current })),
            livingId,
          ),
        ),
    },
  ]

  const save = async () => {
    const p = await addExtraIncome({
      amount: total,
      date,
      memo: memo.trim() || undefined,
      splits: accounts.map((a) => ({ accountId: a.id, amount: splits[a.id] ?? 0 })),
    })
    if (p) setError(p)
    else navigate('/payday')
  }

  return (
    <>
      <Link to="/payday" className="text-emerald-800">
        ← 월급날
      </Link>
      <h1 className="text-2xl font-bold">수입 추가</h1>
      <p className="text-sm text-stone-600">성과급·부수입·용돈처럼 한 번 들어온 돈을 통장별로 나눠요.</p>

      <Card className="flex flex-col gap-3">
        <Field label="받은 금액">
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="받은 날">
          <DateInput value={date} onChange={(v) => v && setDate(v)} />
        </Field>
        <Field label="메모 (선택)">
          <TextInput value={memo} onChange={setMemo} placeholder="예: 연말 성과급" />
        </Field>
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">빠르게 나누기</p>
        <Button variant="secondary" disabled={total <= 0} onClick={quick[0].run}>
          {quick[0].label}
        </Button>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Select ariaLabel="한 번에 넣을 통장" value={oneId} onChange={setOneId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </div>
          <Button variant="secondary" disabled={total <= 0} onClick={quick[1].run}>
            {quick[1].label}
          </Button>
        </div>
        {goals.length > 0 && (
          <Button variant="secondary" disabled={total <= 0} onClick={quick[2].run}>
            {quick[2].label}
          </Button>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">통장별 금액</p>
        {accounts.map((a) => {
          const v = splits[a.id] ?? 0
          return (
            <Field key={a.id} label={`${a.name}${total > 0 && v > 0 ? ` (${Math.round((v / total) * 100)}%)` : ''}`}>
              <MoneyInput value={splits[a.id] ?? null} onChange={(nv) => setSplits((prev) => ({ ...prev, [a.id]: nv }))} />
            </Field>
          )
        })}
        {problem && total > 0 && <p className="text-sm text-red-700">{problem}</p>}
        {total > 0 && !problem && <p className="text-sm text-emerald-800">{withCommas(total)}원을 다 나눴어요.</p>}
      </Card>

      {error && <Notice items={[error]} />}
      <Button className="w-full" disabled={problem !== null} onClick={() => void save()}>
        저장하기
      </Button>
      <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 옮겨 주세요.</p>
    </>
  )
}
