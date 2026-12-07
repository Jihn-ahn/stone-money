// 목표·통장 탭: 목표 목록(우선순위, 달성 불가 경고) + 저축형 통장 목록(잔액, 세전 예상치, 목표 채우기 막대, 대출은 남은 원금·진행률)

import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Card } from '../components/ui'
import { db } from '../db/db'
import { entryAt } from '../lib/cycles'
import { todayKST } from '../lib/date'
import { formatWon } from '../lib/money'
import { loanProgress, savingEstimate } from '../lib/savings'
import { SAVING_LABELS } from '../onboarding/draft'
import GoalList, { FillBar } from './GoalList'
import { useGoalPlan } from './useGoalPlan'

export default function GoalsPage() {
  const today = todayKST()
  const data = useLiveQuery(async () => {
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.kind === 'saving')
    const loans = new Map((await db.loans.toArray()).map((l) => [l.accountId, l]))
    const rules = await db.allocationRules.toArray()
    const rule = rules.length ? entryAt(rules, today) : null
    const monthly = Object.fromEntries((rule?.items ?? []).map((i) => [i.accountId, i.amount]))
    return { accounts, loans, monthly }
  }, [today])
  const ctx = useGoalPlan(today)
  if (!data || ctx === undefined) return null
  const { accounts, loans, monthly } = data
  const active = accounts.filter((a) => a.status === 'active')
  const matured = accounts.filter((a) => a.status === 'matured')

  return (
    <>
      <h1 className="text-2xl font-bold">목표·통장</h1>
      {ctx && <GoalList plan={ctx.plan} />}
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">저축형 통장</h2>
        {active.length === 0 && (
          <Card>
            <p className="text-stone-600">저축형 통장이 아직 없어요.</p>
            <Link to="/settings/accounts" className="text-emerald-800 underline">
              통장 관리에서 추가하기
            </Link>
          </Card>
        )}
        {active.map((a) => {
          const loan = loans.get(a.id)
          const est = a.subtype === 'debt' ? null : savingEstimate(a, monthly[a.id] ?? 0, today)
          const lp = loan ? loanProgress(loan, today) : null
          return (
            <Link key={a.id} to={`/accounts/${a.id}`} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm hover:bg-stone-50">
              <div className="flex items-start justify-between gap-2">
                <span className="flex flex-col">
                  <span className="font-semibold">{a.name}</span>
                  <span className="text-sm text-stone-500">
                    {SAVING_LABELS[a.subtype as keyof typeof SAVING_LABELS] ?? ''}
                    {a.productName ? ` · ${a.productName}` : ''}
                    {a.rate > 0 ? ` · 연 ${a.rate}%` : ''}
                  </span>
                </span>
                <span aria-hidden className="text-stone-400">
                  ›
                </span>
              </div>
              {loan && lp ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-stone-600">남은 원금</span>
                    <span className="text-lg font-bold">{formatWon(loan.principal)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100" aria-label={`${lp.progress}% 갚음`}>
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${lp.progress}%` }} />
                  </div>
                  <span className="text-sm text-stone-500">{lp.progress}% 갚았어요</span>
                </>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-stone-600">잔액</span>
                    <span className="text-lg font-bold">{formatWon(a.balance)}</span>
                  </div>
                  {est && (
                    <div className="flex justify-between text-sm text-stone-500">
                      <span>{est.label}</span>
                      <span>{formatWon(est.amount)}</span>
                    </div>
                  )}
                  {ctx && <FillBar plan={ctx.plan} accountId={a.id} />}
                </>
              )}
            </Link>
          )
        })}
        {active.some((a) => a.subtype !== 'debt') && <p className="text-sm text-stone-500">예상 금액은 세금을 떼기 전 기준 예상치예요.</p>}
      </section>

      {matured.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold text-stone-500">만기 완료</h2>
          {matured.map((a) => (
            <Link key={a.id} to={`/accounts/${a.id}`} className="flex justify-between rounded-2xl bg-white/60 p-4 text-stone-500">
              <span>{a.name}</span>
              <span>만기 완료</span>
            </Link>
          ))}
        </section>
      )}
    </>
  )
}
