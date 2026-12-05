// 이번 주기 월급 금액 바꾸기: [처음부터 다시 나누기] 또는 [차액만 처리]

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AllocationEditor, AllocationSummary } from '../components/AllocationEditor'
import { Button, Card, Field, MoneyInput, Notice } from '../components/ui'
import { db } from '../db/db'
import { validateAllocation } from '../lib/allocation'
import { todayKST } from '../lib/date'
import { formatWon } from '../lib/money'
import { applyAdjustments, checkAdjustments, defaultAdjustments, reducibleAmount, type CycleItem } from '../lib/salaryChange'
import { saveCycleAllocation } from './actions'

type Mode = 'redo' | 'diff'

export default function SalaryChangePage() {
  const today = todayKST()
  const navigate = useNavigate()

  const data = useLiveQuery(async () => {
    const cycles = await db.payCycles.orderBy('id').toArray()
    const current = cycles.filter((c) => c.id <= today).at(-1)
    if (!current) return null
    const dists = await db.distributions.where('cycleId').equals(current.id).toArray()
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && a.subtype !== 'deposit')
    const loans = await db.loans.toArray()
    const profile = await db.salaryProfile.get('me')
    const items: CycleItem[] = accounts.map((a) => ({
      accountId: a.id,
      subtype: a.subtype,
      name: a.name,
      amount: dists.find((d) => d.accountId === a.id)?.amount ?? 0,
    }))
    return {
      current,
      items,
      anyChecked: dists.some((d) => d.checked),
      loanMinimums: Object.fromEntries(loans.map((l) => [l.accountId, l.monthlyPayment])),
      minLivingCost: profile?.minLivingCost ?? 0,
    }
  }, [today])

  if (data === undefined) return null
  if (data === null) return <p className="rounded-2xl bg-white p-4">이번 주기를 찾을 수 없어요.</p>
  return <SalaryChangeForm key={data.current.id} {...data} onDone={() => navigate('/payday')} />
}

function SalaryChangeForm({
  current,
  items,
  anyChecked,
  loanMinimums,
  minLivingCost,
  onDone,
}: {
  current: { id: string; salary: number }
  items: CycleItem[]
  anyChecked: boolean
  loanMinimums: Record<string, number>
  minLivingCost: number
  onDone: () => void
}) {
  const [salary, setSalary] = useState<number | null>(current.salary)
  const [mode, setMode] = useState<Mode | null>(null)
  const [values, setValues] = useState<Record<string, number | null>>(() => Object.fromEntries(items.map((i) => [i.accountId, i.amount])))
  const [adjust, setAdjust] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)

  const newSalary = salary ?? 0
  const diff = newSalary - current.salary
  // 고정비 통장 최소 금액: 이번 주기에 배정된 고정비 금액 (고정비 합계 자동 계산은 가계부 단계에서 연결)
  const fixedTotal = items.find((i) => i.subtype === 'fixed')?.amount ?? 0

  const chooseMode = (m: Mode) => {
    setMode(m)
    setError(null)
    if (m === 'diff') setAdjust(defaultAdjustments(items, diff, loanMinimums))
    if (m === 'redo') setValues(Object.fromEntries(items.map((i) => [i.accountId, i.amount])))
  }

  const redoResult = validateAllocation({
    netPay: newSalary,
    items: items.map((i) => ({ accountId: i.accountId, subtype: i.subtype, amount: values[i.accountId] ?? 0 })),
    fixedTotal,
    loanMinimums,
    minLivingCost,
  })
  const diffIssues = mode === 'diff' ? checkAdjustments(items, diff, adjust, loanMinimums) : []

  const save = async () => {
    const amounts =
      mode === 'redo'
        ? Object.fromEntries(items.map((i) => [i.accountId, values[i.accountId] ?? 0]))
        : Object.fromEntries(applyAdjustments(items, diff, adjust).map((i) => [i.accountId, i.amount]))
    const problem = await saveCycleAllocation(current.id, newSalary, amounts)
    if (problem) setError(problem)
    else onDone()
  }

  const canSave = !anyChecked && newSalary > 0 && (mode === 'redo' ? redoResult.canSave : mode === 'diff' ? diff !== 0 && diffIssues.length === 0 : false)

  return (
    <>
      <Link to="/payday" className="text-emerald-800">
        ← 월급날
      </Link>
      <h1 className="text-2xl font-bold">이번 주기 월급 바꾸기</h1>
      <p className="text-sm text-stone-600">이번 주기만 바뀌어요. 다음 달부터 계속 바뀌는 월급은 '수입 변경'에서 바꿔요(2차).</p>

      {anyChecked && <Notice items={['체크한 항목이 있어요. 월급날 화면에서 체크를 모두 취소한 뒤 바꿔 주세요.']} />}

      <Card className="flex flex-col gap-3">
        <Field label="이번 주기에 실제로 받은 월급">
          <MoneyInput
            value={salary}
            onChange={(v) => {
              setSalary(v)
              setMode(null)
            }}
          />
        </Field>
        <p className="text-sm text-stone-600">
          원래 {formatWon(current.salary)}
          {diff !== 0 && <strong className={diff > 0 ? 'text-emerald-700' : 'text-amber-700'}> → {diff > 0 ? `${formatWon(diff)} 늘었어요` : `${formatWon(-diff)} 줄었어요`}</strong>}
        </p>
      </Card>

      {diff !== 0 && newSalary > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">처음부터 다시 나눌까요, 차이 나는 금액만 처리할까요?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mode === 'redo' ? 'primary' : 'secondary'} onClick={() => chooseMode('redo')}>
              다시 나누기
            </Button>
            <Button variant={mode === 'diff' ? 'primary' : 'secondary'} onClick={() => chooseMode('diff')}>
              차액만 처리
            </Button>
          </div>
        </Card>
      )}

      {mode === 'redo' && (
        <>
          <AllocationSummary netPay={newSalary} result={redoResult} />
          <AllocationEditor
            netPay={newSalary}
            rows={items.map((i) => ({ key: i.accountId, subtype: i.subtype, name: i.name }))}
            values={values}
            onChange={(key, v) => setValues((prev) => ({ ...prev, [key]: v }))}
            result={redoResult}
            fixedTotal={fixedTotal}
            loanMinimums={loanMinimums}
            onFillRemainder={() => {
              const living = items.find((i) => i.subtype === 'living')
              if (living) setValues((prev) => ({ ...prev, [living.accountId]: (prev[living.accountId] ?? 0) + Math.max(0, redoResult.remaining) }))
            }}
          />
        </>
      )}

      {mode === 'diff' && (
        <Card className="flex flex-col gap-3">
          <p className="font-semibold">{diff > 0 ? `늘어난 ${formatWon(diff)}을 어디에 넣을까요?` : `줄어든 ${formatWon(-diff)}을 어디서 뺄까요?`}</p>
          {items.map((i) => {
            const max = diff < 0 ? reducibleAmount(i, loanMinimums) : null
            const after = i.amount + (diff > 0 ? 1 : -1) * (adjust[i.accountId] ?? 0)
            return (
              <div key={i.accountId} className="flex flex-col gap-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{i.name}</span>
                  <span className="text-stone-500">
                    {formatWon(i.amount)} → {formatWon(after)}
                  </span>
                </div>
                {max === 0 ? (
                  <p className="text-sm text-stone-400">{i.subtype === 'fixed' ? '고정비 통장은 줄일 수 없어요.' : '더 줄일 수 없어요.'}</p>
                ) : (
                  <MoneyInput
                    value={adjust[i.accountId] ?? null}
                    onChange={(v) => setAdjust((prev) => ({ ...prev, [i.accountId]: v ?? 0 }))}
                  />
                )}
              </div>
            )
          })}
          <Notice items={diffIssues} />
        </Card>
      )}

      {error && <Notice items={[error]} />}

      {mode && (
        <Button className="w-full" disabled={!canSave} onClick={() => void save()}>
          이번 주기에 적용하기
        </Button>
      )}
    </>
  )
}
