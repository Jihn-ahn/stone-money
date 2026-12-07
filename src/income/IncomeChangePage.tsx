// 수입 변경(월급 인상·이직 등): 새 실수령액 + 언제부터 → [다시 나누기](비율 그대로 미리 채움) / [차액만 처리] → 바뀌기 전후 비교 → 저장

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AllocationEditor, AllocationSummary } from '../components/AllocationEditor'
import { Button, Card, Field, MoneyInput, Notice } from '../components/ui'
import { db } from '../db/db'
import { validateAllocation } from '../lib/allocation'
import { entryAt } from '../lib/cycles'
import { addDays, parseDate, todayKST, type DateStr } from '../lib/date'
import { scaleAllocation } from '../lib/income'
import { formatWon } from '../lib/money'
import { applyAdjustments, checkAdjustments, defaultAdjustments, type CycleItem } from '../lib/salaryChange'
import { DiffAdjustCard } from '../payday/DiffAdjustCard'
import { saveAllocationSettings } from '../settings/actions'

type Mode = 'redo' | 'diff'
const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

export default function IncomeChangePage() {
  const today = todayKST()
  const data = useLiveQuery(async () => {
    const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1)
    const profile = await db.salaryProfile.get('me')
    if (!current || !profile) return null
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && a.subtype !== 'deposit')
    const rules = await db.allocationRules.toArray()
    const loans = await db.loans.toArray()
    const dists = await db.distributions.where('cycleId').equals(current.id).toArray()
    const payments = await db.fixedPayments.where('cycleId').equals(current.id).toArray()
    const itemsAt = (date: DateStr): CycleItem[] => {
      const rule = rules.length ? entryAt(rules, date) : null
      return accounts.map((a) => ({ accountId: a.id, subtype: a.subtype, name: a.name, amount: rule?.items.find((i) => i.accountId === a.id)?.amount ?? 0 }))
    }
    const nextStart = addDays(current.endDate, 1)
    return {
      current,
      nextStart,
      base: {
        current: { items: itemsAt(current.id), netPay: entryAt(profile.history, current.id).netPay },
        next: { items: itemsAt(nextStart), netPay: entryAt(profile.history, nextStart).netPay },
      },
      anyChecked: dists.some((d) => d.checked),
      fixedTotal: payments.reduce((s, p) => s + p.plannedAmount, 0),
      loanMinimums: Object.fromEntries(loans.map((l) => [l.accountId, l.monthlyPayment])),
      minLivingCost: profile.minLivingCost,
    }
  }, [today])
  if (data === undefined) return null
  if (data === null) return <p className="rounded-2xl bg-white p-4">이번 주기를 준비하고 있어요.</p>
  return <IncomeChangeForm key={data.current.id} {...data} />
}

function IncomeChangeForm(props: {
  current: { id: DateStr; endDate: DateStr }
  nextStart: DateStr
  base: Record<'current' | 'next', { items: CycleItem[]; netPay: number }>
  anyChecked: boolean
  fixedTotal: number
  loanMinimums: Record<string, number>
  minLivingCost: number
}) {
  const { current, nextStart, anyChecked, fixedTotal, loanMinimums, minLivingCost } = props
  const navigate = useNavigate()
  const [from, setFrom] = useState<'current' | 'next'>('next')
  const { items, netPay: oldPay } = props.base[from]
  const [pay, setPay] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const [values, setValues] = useState<Record<string, number | null>>({})
  const [adjust, setAdjust] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)
  const newPay = pay ?? 0
  const diff = newPay - oldPay

  const reset = () => {
    setMode(null)
    setError(null)
  }
  const chooseMode = (m: Mode) => {
    setMode(m)
    setError(null)
    if (m === 'redo') setValues(scaleAllocation(items, oldPay, newPay, loanMinimums))
    if (m === 'diff') setAdjust(defaultAdjustments(items, diff, loanMinimums))
  }

  const redoResult = validateAllocation({
    netPay: newPay,
    items: items.map((i) => ({ accountId: i.accountId, subtype: i.subtype, amount: values[i.accountId] ?? 0 })),
    fixedTotal,
    loanMinimums,
    minLivingCost,
  })
  const diffIssues = mode === 'diff' ? checkAdjustments(items, diff, adjust, loanMinimums) : []
  const after: Record<string, number> =
    mode === 'redo'
      ? Object.fromEntries(items.map((i) => [i.accountId, values[i.accountId] ?? 0]))
      : Object.fromEntries(applyAdjustments(items, diff, adjust).map((i) => [i.accountId, i.amount]))
  const canSave = newPay > 0 && diff !== 0 && (mode === 'redo' ? redoResult.canSave : mode === 'diff' ? diffIssues.length === 0 : false)

  const save = async () => {
    const problem = await saveAllocationSettings(current, from, newPay, after)
    if (problem) setError(problem)
    else navigate('/payday')
  }

  return (
    <>
      <Link to="/payday" className="text-emerald-800">
        ← 월급날
      </Link>
      <h1 className="text-2xl font-bold">수입 변경</h1>
      <p className="text-sm text-stone-600">월급이 오르거나 이직해서 앞으로 계속 바뀌는 실수령액을 바꿔요. 지난 주기 기록은 그대로예요.</p>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">언제부터 바뀌나요?</p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={from === 'current' ? 'primary' : 'secondary'} pressed={from === 'current'}
            disabled={anyChecked}
            onClick={() => {
              setFrom('current')
              reset()
            }}
          >
            이번 주기부터
          </Button>
          <Button
            variant={from === 'next' ? 'primary' : 'secondary'} pressed={from === 'next'}
            onClick={() => {
              setFrom('next')
              reset()
            }}
          >
            다음 주기부터
          </Button>
        </div>
        <p className="text-sm text-stone-500">
          {from === 'current' ? `${short(current.id)}에 시작한 이번 주기부터 바뀌어요.` : `${short(nextStart)} 월급부터 바뀌어요.`}
          {anyChecked && ' 이번 주기에 이미 체크한 이체가 있어서 [다음 주기부터]만 고를 수 있어요.'}
        </p>
      </Card>

      <Card className="flex flex-col gap-2">
        <Field label="새 월 실수령액">
          <MoneyInput
            value={pay}
            onChange={(v) => {
              setPay(v)
              reset()
            }}
          />
        </Field>
        <p className="text-sm text-stone-600">
          지금 {formatWon(oldPay)}
          {pay !== null && diff !== 0 && (
            <strong className={diff > 0 ? 'text-emerald-700' : 'text-amber-700'}> → {diff > 0 ? `${formatWon(diff)} 늘어요` : `${formatWon(-diff)} 줄어요`}</strong>
          )}
        </p>
      </Card>

      {pay !== null && diff !== 0 && newPay > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">처음부터 다시 나눌까요, 차이 나는 금액만 처리할까요?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mode === 'redo' ? 'primary' : 'secondary'} pressed={mode === 'redo'} onClick={() => chooseMode('redo')}>
              다시 나누기
            </Button>
            <Button variant={mode === 'diff' ? 'primary' : 'secondary'} pressed={mode === 'diff'} onClick={() => chooseMode('diff')}>
              차액만 처리
            </Button>
          </div>
          {mode === 'redo' && <p className="text-sm text-stone-500">지금 비율 그대로 늘리거나 줄인 금액을 미리 채웠어요. 고칠 수 있어요.</p>}
        </Card>
      )}

      {mode === 'redo' && (
        <>
          <AllocationSummary netPay={newPay} result={redoResult} />
          <AllocationEditor
            netPay={newPay}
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
        <DiffAdjustCard
          items={items}
          diff={diff}
          adjust={adjust}
          onChange={(id, v) => setAdjust((prev) => ({ ...prev, [id]: v }))}
          loanMinimums={loanMinimums}
          issues={diffIssues}
        />
      )}

      {mode && (
        <Card>
          <p className="mb-2 font-semibold">바뀌기 전 → 후</p>
          <ul className="divide-y divide-stone-100 text-sm">
            {items.map((i) => (
              <li key={i.accountId} className="flex justify-between py-1.5">
                <span>{i.name}</span>
                <span className={after[i.accountId] !== i.amount ? 'font-semibold' : 'text-stone-500'}>
                  {formatWon(i.amount)} → {formatWon(after[i.accountId] ?? 0)}
                </span>
              </li>
            ))}
            <li className="flex justify-between py-1.5 font-semibold">
              <span>월 실수령액</span>
              <span>
                {formatWon(oldPay)} → {formatWon(newPay)}
              </span>
            </li>
          </ul>
        </Card>
      )}

      {error && <Notice items={[error]} />}
      {mode && (
        <Button className="w-full" disabled={!canSave} onClick={() => void save()}>
          저장하기
        </Button>
      )}
    </>
  )
}
