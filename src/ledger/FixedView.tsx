// 가계부 > 고정비 통장: 이번 주기 납부 체크, 납부 현황, 연간 지출 적립 현황

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Button, Card, Field, MoneyInput, Sheet } from '../components/ui'
import { db } from '../db/db'
import type { Account, FixedExpense, FixedPayment, PayCycle } from '../db/types'
import { parseDate, type DateStr } from '../lib/date'
import { accruedSince, defaultPayAmount, dueDateInCycle, isPayable, payStatus, paySummary, type PayStatus } from '../lib/fixedPayment'
import { formatWon } from '../lib/money'
import { payFixed, setActualBalance, unpayFixed } from './actions'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

const STATUS: Record<PayStatus, { text: string; className: string } | null> = {
  paid: null,
  overdue: { text: '납부일 지남', className: 'bg-red-50 text-red-700' },
  today: { text: '오늘 납부', className: 'bg-amber-50 text-amber-800' },
  soon: { text: '곧 납부', className: 'bg-amber-50 text-amber-800' },
  later: null,
}

export function BalanceSheet({ account, today, onClose }: { account: Account; today: DateStr; onClose: () => void }) {
  const [actual, setActual] = useState<number | null>(account.balance)
  return (
    <Sheet title="실제 잔액 맞추기" onClose={onClose}>
      <p className="text-sm text-stone-600">은행 앱에 보이는 {account.name} 잔액을 입력해 주세요. 앱의 잔액을 그 금액으로 바꾸고, 차이를 기록해 둬요.</p>
      <p className="text-sm">지금 앱의 잔액: {formatWon(account.balance)}</p>
      <Field label="실제 잔액">
        <MoneyInput value={actual} onChange={setActual} />
      </Field>
      <Button disabled={actual === null} onClick={() => void setActualBalance(account.id, actual ?? 0, today).then(onClose)}>
        맞추기
      </Button>
    </Sheet>
  )
}

function PayRow({
  payment,
  expense,
  cycle,
  today,
  onShort,
}: {
  payment: FixedPayment
  expense: FixedExpense
  cycle: PayCycle
  today: DateStr
  onShort: (n: number) => void
}) {
  const due = defaultPayAmount(expense, payment.plannedAmount)
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState<number | null>(due)
  const dueDate = expense.kind === 'monthly' && expense.dueDay ? dueDateInCycle({ start: cycle.id, end: cycle.endDate }, expense.dueDay) : null
  const status = STATUS[payStatus(payment.paid, dueDate, today)]
  const sub =
    expense.kind === 'monthly' && dueDate
      ? `매달 ${expense.dueDay}일 · ${short(dueDate)}`
      : expense.kind === 'annual'
        ? `연간 지출 · ${expense.dueMonth}월 납부`
        : '고정비 합계'

  const toggle = async (checked: boolean) => {
    if (!checked) return unpayFixed(payment.id)
    const short = await payFixed(payment.id, editing ? (amount ?? 0) : due, today)
    if (short) onShort(short)
    else setEditing(false)
  }

  return (
    <li className="py-2">
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="h-6 w-6 shrink-0 accent-emerald-700"
          checked={payment.paid}
          disabled={!payment.paid && editing && !amount}
          onChange={(e) => void toggle(e.target.checked)}
        />
        <span className="flex flex-1 flex-col">
          <span className={`font-medium ${payment.paid ? 'text-stone-400 line-through' : ''}`}>{expense.name}</span>
          <span className="text-xs text-stone-500">
            {payment.paid && payment.paidDate ? `${short(payment.paidDate)} 납부` : sub}
          </span>
        </span>
        {status && <span className={`rounded-full px-2 py-0.5 text-xs ${status.className}`}>{status.text}</span>}
        <span className={`text-right font-semibold ${payment.paid ? 'text-stone-400' : ''}`}>
          {formatWon(payment.paid ? payment.paidAmount : due)}
        </span>
      </label>
      {!payment.paid &&
        (editing ? (
          <div className="mt-1 ml-9">
            <MoneyInput value={amount} onChange={setAmount} />
            <p className="mt-1 text-xs text-stone-500">입력한 금액으로 체크돼요. 이번 주기만 바뀌어요.</p>
          </div>
        ) : (
          <button type="button" className="ml-9 min-h-11 text-sm text-emerald-800" onClick={() => setEditing(true)}>
            실제 금액이 달라요
          </button>
        ))}
    </li>
  )
}

export function FixedView({ account, cycle, today }: { account: Account; cycle: PayCycle; today: DateStr }) {
  const [shortfall, setShortfall] = useState(0)
  const [showBalance, setShowBalance] = useState(false)

  const data = useLiveQuery(async () => {
    const expenses = await db.fixedExpenses.orderBy('order').toArray()
    const all = await db.fixedPayments.toArray()
    return { expenses: new Map(expenses.map((e) => [e.id, e])), all }
  }, [])
  if (!data) return null
  const { expenses, all } = data
  const c = { start: cycle.id, end: cycle.endDate }

  const rows = all
    .filter((p) => p.cycleId === cycle.id && expenses.has(p.fixedExpenseId))
    .sort((a, b) => expenses.get(a.fixedExpenseId)!.order - expenses.get(b.fixedExpenseId)!.order)
  const payable = rows.filter((p) => isPayable(expenses.get(p.fixedExpenseId)!, c))
  const summary = paySummary(payable.map((p) => ({ paid: p.paid, dueAmount: defaultPayAmount(expenses.get(p.fixedExpenseId)!, p.plannedAmount) })))
  const annual = [...expenses.values()].filter((e) => e.kind === 'annual' && e.active)

  return (
    <>
      <Card className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-stone-600">고정비 통장 잔액</span>
          <span className="text-2xl font-bold">{formatWon(account.balance)}</span>
        </div>
        <p className="text-sm text-stone-500">
          이번 주기 납부 {summary.paidCount} / {summary.total} · 아직 낼 금액 {formatWon(summary.unpaidAmount)}
        </p>
        <Button variant="ghost" className="self-start px-0" onClick={() => setShowBalance(true)}>
          실제 잔액 맞추기
        </Button>
      </Card>

      {shortfall > 0 && (
        <Card className="flex flex-col gap-2 border-2 border-amber-300">
          <p className="font-semibold">고정비 통장 잔액이 {formatWon(shortfall)} 부족해요.</p>
          <p className="text-sm text-stone-600">
            월급날 화면에서 고정비 통장 이체를 먼저 체크하거나, 은행 앱의 실제 잔액으로 맞춰 주세요.
          </p>
          <Button variant="secondary" onClick={() => setShowBalance(true)}>
            실제 잔액 맞추기
          </Button>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">이번 주기 납부</h2>
        <p className="text-sm text-stone-500">자동이체·납부가 끝나면 체크해 주세요. 잘못 체크했다면 다시 눌러 취소할 수 있어요.</p>
        {payable.length === 0 ? (
          <p className="py-4 text-center text-stone-500">이번 주기에 낼 고정비가 없어요.</p>
        ) : (
          <ul className="mt-1 divide-y divide-stone-100">
            {payable.map((p) => (
              <PayRow
                key={p.id}
                payment={p}
                expense={expenses.get(p.fixedExpenseId)!}
                cycle={cycle}
                today={today}
                onShort={(n) => setShortfall(n)}
              />
            ))}
          </ul>
        )}
      </Card>

      {annual.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">연간 지출 적립 현황</h2>
          {annual.map((e) => {
            const saved = Math.min(e.amount, accruedSince(all, e, cycle.id, true))
            const thisCycle = rows.find((r) => r.fixedExpenseId === e.id)?.plannedAmount ?? 0
            return (
              <div key={e.id} className="flex flex-col gap-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">
                    {e.name} <span className="text-stone-500">· {e.dueMonth}월 납부</span>
                  </span>
                  <span>
                    {formatWon(saved)} / {formatWon(e.amount)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                  <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(saved / e.amount) * 100}%` }} />
                </div>
                <p className="text-xs text-stone-500">이번 주기 적립 {formatWon(thisCycle)}</p>
              </div>
            )
          })}
        </Card>
      )}

      {showBalance && (
        <BalanceSheet
          account={account}
          today={today}
          onClose={() => {
            setShowBalance(false)
            setShortfall(0)
          }}
        />
      )}
    </>
  )
}
