// 설정 > 분배 설정: 월 실수령액과 통장별 금액, [목표 기반 배분 제안]. [이번 주기부터] / [다음 주기부터] 적용

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AllocationEditor, AllocationSummary } from '../components/AllocationEditor'
import { Button, Card, Field, MoneyInput, Notice } from '../components/ui'
import { db } from '../db/db'
import type { Account, PayCycle } from '../db/types'
import { validateAllocation } from '../lib/allocation'
import { entryAt } from '../lib/cycles'
import { addDays, parseDate, todayKST, type DateStr } from '../lib/date'
import { saveAllocationSettings } from './actions'
import { priorityAllocation } from '../lib/goal'
import { useGoalPlan } from '../goals/useGoalPlan'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

export default function AllocationSettingsPage() {
  const today = todayKST()
  const data = useLiveQuery(async () => {
    const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1)
    if (!current) return null
    const nextStart = addDays(current.endDate, 1)
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && a.subtype !== 'deposit')
    const rules = await db.allocationRules.toArray()
    const profile = await db.salaryProfile.get('me')
    const loans = await db.loans.toArray()
    const dists = await db.distributions.where('cycleId').equals(current.id).toArray()
    const payments = await db.fixedPayments.where('cycleId').equals(current.id).toArray()
    const rule = entryAt(rules, nextStart)
    return {
      current,
      accounts,
      netPay: profile ? entryAt(profile.history, nextStart).netPay : 0,
      amounts: Object.fromEntries(accounts.map((a) => [a.id, rule?.items.find((i) => i.accountId === a.id)?.amount ?? 0])),
      anyChecked: dists.some((d) => d.checked),
      fixedTotal: payments.reduce((s, p) => s + p.plannedAmount, 0),
      loanMinimums: Object.fromEntries(loans.map((l) => [l.accountId, l.monthlyPayment])),
      minLivingCost: profile?.minLivingCost ?? 0,
    }
  }, [today])

  if (data === undefined) return null
  if (data === null) return <p className="rounded-2xl bg-white p-4">이번 주기를 준비하고 있어요.</p>
  return <AllocationForm key={data.current.id} {...data} />
}

function AllocationForm(props: {
  current: PayCycle
  accounts: Account[]
  netPay: number
  amounts: Record<string, number>
  anyChecked: boolean
  fixedTotal: number
  loanMinimums: Record<string, number>
  minLivingCost: number
}) {
  const { current, accounts, anyChecked, fixedTotal, loanMinimums, minLivingCost } = props
  const navigate = useNavigate()
  const [netPay, setNetPay] = useState<number | null>(props.netPay)
  const [values, setValues] = useState<Record<string, number | null>>(props.amounts)
  const [from, setFrom] = useState<'current' | 'next'>('next')
  const [error, setError] = useState<string | null>(null)
  const pay = netPay ?? 0

  const result = validateAllocation({
    netPay: pay,
    items: accounts.map((a) => ({ accountId: a.id, subtype: a.subtype, amount: values[a.id] ?? 0 })),
    fixedTotal,
    loanMinimums,
    minLivingCost,
  })
  const living = accounts.find((a) => a.subtype === 'living')
  const nextStart = addDays(current.endDate, 1)

  const save = async () => {
    const problem = await saveAllocationSettings(
      current,
      from,
      pay,
      Object.fromEntries(accounts.map((a) => [a.id, values[a.id] ?? 0])),
    )
    if (problem) setError(problem)
    else navigate('/settings')
  }

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">분배 설정</h1>

      <Card>
        <Field label="월 실수령액" hint="세금 등을 떼고 실제로 통장에 들어오는 월급이에요.">
          <MoneyInput value={netPay} onChange={setNetPay} />
        </Field>
      </Card>

      <AllocationSummary netPay={pay} result={result} />
      <AllocationEditor
        netPay={pay}
        rows={accounts.map((a) => ({ key: a.id, subtype: a.subtype, name: a.name }))}
        values={values}
        onChange={(key, v) => setValues((prev) => ({ ...prev, [key]: v }))}
        result={result}
        fixedTotal={fixedTotal}
        loanMinimums={loanMinimums}
        onFillRemainder={() => {
          if (living) setValues((prev) => ({ ...prev, [living.id]: (prev[living.id] ?? 0) + Math.max(0, result.remaining) }))
        }}
      />
      <GoalSuggestButton
        netPay={pay}
        fixedTotal={fixedTotal}
        loanMinimums={loanMinimums}
        minLivingCost={minLivingCost}
        accounts={accounts}
        onApply={(amounts) => setValues(Object.fromEntries(accounts.map((a) => [a.id, amounts[a.id] ?? 0])))}
      />
      <p className="text-sm text-stone-500">
        통장을 추가하거나 순서를 바꾸려면{' '}
        <Link to="/settings/accounts" className="text-emerald-800 underline">
          통장 관리
        </Link>
        로 가세요. 예금은 매달 넣는 통장이 아니라서 여기 나오지 않아요.
      </p>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">언제부터 바꿀까요?</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant={from === 'current' ? 'primary' : 'secondary'} pressed={from === 'current'} disabled={anyChecked} onClick={() => setFrom('current')}>
            이번 주기부터
          </Button>
          <Button variant={from === 'next' ? 'primary' : 'secondary'} pressed={from === 'next'} onClick={() => setFrom('next')}>
            다음 주기부터
          </Button>
        </div>
        <p className="text-sm text-stone-500">
          {from === 'current'
            ? `${short(current.id)}에 시작한 이번 주기 이체 금액도 바뀌어요.`
            : `${short(nextStart)} 월급부터 바뀌어요. 이번 주기 금액은 그대로예요.`}
          {anyChecked && ' 이번 주기에 이미 체크한 이체가 있어서 [다음 주기부터]만 고를 수 있어요.'}
        </p>
      </Card>

      {error && <Notice items={[error]} />}
      <Button className="w-full" disabled={!result.canSave || pay <= 0} onClick={() => void save()}>
        저장하기
      </Button>
    </>
  )
}

/** [목표 기반 배분 제안]: 우선순위 배분 규칙으로 계산한 금액을 칸에 채운다 (저장해야 바뀜) */
function GoalSuggestButton(props: {
  netPay: number
  fixedTotal: number
  loanMinimums: Record<string, number>
  minLivingCost: number
  accounts: Account[]
  onApply: (amounts: Record<string, number>) => void
}) {
  const ctx = useGoalPlan(todayKST())
  const [done, setDone] = useState(false)
  const fixed = props.accounts.find((a) => a.subtype === 'fixed')
  const living = props.accounts.find((a) => a.subtype === 'living')
  if (!ctx || !fixed || !living) return null
  const goals = ctx.plan.views.filter((v) => !v.isDeposit && !v.needsTerm && v.need > 0)
  if (ctx.plan.views.length === 0) return null
  const suggest = () => {
    const r = priorityAllocation({
      netPay: props.netPay,
      fixedAccountId: fixed.id,
      livingAccountId: living.id,
      fixedTotal: props.fixedTotal,
      loanMinimums: props.loanMinimums,
      minLivingCost: props.minLivingCost,
      goals: goals.map((v) => ({ id: v.goal.id, accountId: v.goal.accountId, need: v.need })),
    })
    props.onApply(r.amounts)
    setDone(true)
  }
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={suggest}>
        목표 기반 배분 제안
      </Button>
      {done && <Notice tone="info" items={['목표 우선순위대로 금액을 채웠어요. 고칠 수 있고, [저장하기]를 눌러야 바뀌어요. 목표가 없는 통장은 0원이 돼요.']} />}
    </div>
  )
}
