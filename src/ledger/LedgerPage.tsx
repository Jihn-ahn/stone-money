// 가계부 화면: 통장 선택, 잔액·하루 사용 가능 금액, 카테고리 도넛, 이번 주기 지출 목록

import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { Card } from '../components/ui'
import { db } from '../db/db'
import type { Category, Transaction } from '../db/types'
import { parseDate, todayKST, type DateStr } from '../lib/date'
import { categoryTotals, type CategoryTotal } from '../lib/expense'
import { dailyBudget } from '../lib/ledger'
import { formatWon } from '../lib/money'
import { daysLeftInCycle } from '../lib/payCycle'
import { ClosingCard } from './ClosingCard'
import { FixedView } from './FixedView'

const COLORS = ['#047857', '#0ea5e9', '#f59e0b', '#e11d48', '#8b5cf6', '#14b8a6', '#78716c', '#84cc16', '#f97316', '#64748b']

const dayLabel = (s: DateStr) => {
  const { month, day } = parseDate(s)
  const w = '일월화수목금토'[new Date(`${s}T00:00:00Z`).getUTCDay()]
  return `${month}월 ${day}일 (${w})`
}

function Donut({ totals, names }: { totals: CategoryTotal[]; names: Map<string, string> }) {
  const r = 15.9155 // 둘레 100
  let offset = 0
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 36 36" className="h-28 w-28 shrink-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="#e7e5e4" strokeWidth="5" />
        {totals.map((t, i) => {
          const len = t.ratio * 100
          const el = (
            <circle
              key={t.categoryId}
              cx="18"
              cy="18"
              r={r}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth="5"
              strokeDasharray={`${len} ${100 - len}`}
              strokeDashoffset={-offset}
            />
          )
          offset += len
          return el
        })}
      </svg>
      <ul className="flex flex-1 flex-col gap-1 text-sm">
        {totals.map((t, i) => (
          <li key={t.categoryId} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="flex-1">{names.get(t.categoryId) ?? '기타'}</span>
            <span className="text-stone-500">{Math.round(t.ratio * 100)}%</span>
            <span className="w-20 text-right font-medium">{formatWon(t.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function LedgerPage() {
  const today = todayKST()
  const [params, setParams] = useSearchParams()

  const data = useLiveQuery(async () => {
    const cycles = await db.payCycles.orderBy('id').toArray()
    const cycle = cycles.filter((c) => c.id <= today).at(-1)
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.kind === 'cash' && a.status === 'active')
    const categories: Category[] = await db.categories.orderBy('order').toArray()
    const expenses: Transaction[] = cycle ? await db.transactions.where('date').between(cycle.id, cycle.endDate, true, true).toArray() : []
    return { cycle, accounts, categories, expenses }
  }, [today])

  if (!data) return null
  const { cycle, accounts, categories, expenses } = data
  const spendable = accounts.filter((a) => a.subtype === 'living' || a.subtype === 'free')
  const selectedId = params.get('a') ?? spendable[0]?.id ?? ''
  const selected = accounts.find((a) => a.id === selectedId)
  const names = new Map(categories.map((c) => [c.id, c.name]))

  const mine = expenses.filter((e) => e.accountId === selectedId).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const totals = categoryTotals(mine)
  const spent = mine.reduce((s, e) => s + e.amount, 0)
  const byDate = new Map<DateStr, Transaction[]>()
  for (const e of mine) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e])

  return (
    <>
      <h1 className="text-2xl font-bold">가계부</h1>
      <ClosingCard today={today} />

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setParams({ a: a.id }, { replace: true })}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-base ${
              a.id === selectedId ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-300 bg-white text-stone-700'
            }`}
          >
            {a.name}
          </button>
        ))}
      </div>

      {!selected || !cycle ? (
        <p className="rounded-2xl bg-white p-4 text-stone-600">이번 주기를 준비하고 있어요.</p>
      ) : selected.subtype === 'fixed' ? (
        <FixedView account={selected} cycle={cycle} today={today} />
      ) : (
        <>
          <Card className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <span className="text-stone-600">이번 주기 남은 금액</span>
              <span className="text-2xl font-bold">{formatWon(selected.balance)}</span>
            </div>
            <div className="flex items-baseline justify-between rounded-xl bg-emerald-50 px-3 py-2 text-emerald-900">
              <span>하루에 쓸 수 있는 금액</span>
              <span className="text-lg font-bold">{formatWon(dailyBudget(selected.balance, today, { start: cycle.id, end: cycle.endDate }))}</span>
            </div>
            <p className="text-sm text-stone-500">
              다음 월급날까지 {daysLeftInCycle(today, { start: cycle.id, end: cycle.endDate })}일 (오늘 포함) · 이번 주기 지출 {formatWon(spent)}
            </p>
          </Card>

          <Link
            to={`/ledger/new?a=${selected.id}`}
            className="flex min-h-12 items-center justify-center rounded-xl bg-emerald-700 text-base font-semibold text-white hover:bg-emerald-800"
          >
            + 지출 기록하기
          </Link>

          {totals.length > 0 && (
            <Card>
              <h2 className="mb-3 font-semibold">카테고리별 지출</h2>
              <Donut totals={totals} names={names} />
            </Card>
          )}

          <Card>
            <h2 className="font-semibold">이번 주기 지출</h2>
            {mine.length === 0 ? (
              <p className="py-4 text-center text-stone-500">아직 기록한 지출이 없어요.</p>
            ) : (
              [...byDate.entries()].map(([date, list]) => (
                <div key={date} className="mt-3">
                  <p className="text-sm text-stone-500">{dayLabel(date)}</p>
                  <ul className="divide-y divide-stone-100">
                    {list.map((e) => (
                      <li key={e.id}>
                        <Link to={`/ledger/${e.id}`} className="flex min-h-12 items-center gap-3 py-2">
                          <span className="flex flex-1 flex-col">
                            <span className="font-medium">{names.get(e.categoryId) ?? '기타'}</span>
                            {(e.memo || e.payMethod === 'credit') && (
                              <span className="text-sm text-stone-500">
                                {[e.payMethod === 'credit' ? '신용카드' : '', e.memo ?? ''].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </span>
                          <span className="font-semibold">-{formatWon(e.amount)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </Card>
        </>
      )}
    </>
  )
}
