// 홈: 알림 배너(최대 3개), 순자산, 통장별 잔액, 목표 진행률, 이번 주기 분배 도넛, 저축률

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Donut } from '../components/Donut'
import { Card, Sheet } from '../components/ui'
import { db } from '../db/db'
import { todayKST } from '../lib/date'
import { accruedSince, dueDateInCycle, isPayable, payStatus } from '../lib/fixedPayment'
import { buildBanners, netWorth, savingsRate, type Banner } from '../lib/home'
import { applyPayment } from '../lib/loan'
import { formatWon } from '../lib/money'
import { nextCycleToClose } from '../ledger/closing'
import { dismissBanner } from './actions'
import { useGoalPlan } from '../goals/useGoalPlan'

const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

function InstallSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="홈 화면에 추가하기" onClose={onClose}>
      <div className="flex flex-col gap-3 text-base">
        <div>
          <p className="font-semibold">아이폰 (Safari)</p>
          <ol className="list-decimal pl-5 text-stone-700">
            <li>화면 아래 가운데 공유 버튼(네모에 위쪽 화살표)을 눌러요.</li>
            <li>목록을 내려 [홈 화면에 추가]를 눌러요.</li>
            <li>오른쪽 위 [추가]를 눌러요.</li>
          </ol>
        </div>
        <div>
          <p className="font-semibold">안드로이드 (Chrome)</p>
          <ol className="list-decimal pl-5 text-stone-700">
            <li>오른쪽 위 점 세 개(⋮) 메뉴를 눌러요.</li>
            <li>[홈 화면에 추가] 또는 [앱 설치]를 눌러요.</li>
            <li>[추가] 또는 [설치]를 눌러요.</li>
          </ol>
        </div>
        <p className="text-sm text-stone-500">데이터는 이 기기의 브라우저에만 저장돼요. 같은 브라우저로 추가해야 지금까지 입력한 내용이 그대로 보여요.</p>
      </div>
    </Sheet>
  )
}

function BannerItem({ banner, onOpen }: { banner: Banner; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-amber-200 bg-amber-50 text-amber-950">
      <button type="button" className="min-h-12 flex-1 px-4 py-2 text-left" onClick={onOpen}>
        {banner.text} <span aria-hidden>›</span>
      </button>
      <button
        type="button"
        aria-label="알림 닫기"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-amber-800 hover:bg-amber-100"
        onClick={() => void dismissBanner(banner.key)}
      >
        ✕
      </button>
    </div>
  )
}

export default function HomePage() {
  const today = todayKST()
  const navigate = useNavigate()
  const [showInstall, setShowInstall] = useState(false)
  const goalCtx = useGoalPlan(today)

  const data = useLiveQuery(async () => {
    const settings = await db.settings.get('app')
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active')
    const loans = await db.loans.toArray()
    const cycles = await db.payCycles.orderBy('id').toArray()
    const index = cycles.findLastIndex((c) => c.id <= today)
    const current = cycles[index]
    const previous = index > 0 ? cycles[index - 1] : undefined
    const dists = current ? await db.distributions.where('cycleId').anyOf([current.id, previous?.id ?? '']).toArray() : []
    const expenses = await db.fixedExpenses.toArray()
    const payments = await db.fixedPayments.toArray()
    const closing = await nextCycleToClose(today)
    return { settings, accounts, loans, cycles, current, previous, dists, expenses, payments, closing }
  }, [today])
  if (!data) return null
  const { settings, accounts, loans, cycles, current, previous, dists, expenses, payments, closing } = data

  const byId = new Map(accounts.map((a) => [a.id, a]))
  const loanOf = new Map(loans.map((l) => [l.accountId, l]))
  const worth = netWorth(accounts, loans.map((l) => l.principal))
  const fixedAccount = accounts.find((a) => a.subtype === 'fixed')

  const currentDists = current ? dists.filter((d) => d.cycleId === current.id) : []
  const cycle = current ? { start: current.id, end: current.endDate } : null
  const currentPayments = current ? payments.filter((p) => p.cycleId === current.id) : []
  const expenseOf = new Map(expenses.map((e) => [e.id, e]))

  const banners = buildBanners({
    today,
    current: current ? { id: current.id, uncheckedCount: currentDists.filter((d) => !d.checked).length, fixedAdjust: current.fixedAdjust } : null,
    previousUnchecked: previous ? { cycleId: previous.id, count: dists.filter((d) => d.cycleId === previous.id && !d.checked).length } : null,
    fixedDue: cycle
      ? currentPayments.flatMap((p) => {
          const e = expenseOf.get(p.fixedExpenseId)
          if (!e || e.kind !== 'monthly' || !e.dueDay) return []
          const dueDate = dueDateInCycle(cycle, e.dueDay)
          return [{ expenseId: e.id, name: e.name, dueDate, status: payStatus(p.paid, dueDate, today) }]
        })
      : [],
    closingCycleId: closing?.id ?? null,
    annualDue: cycle
      ? currentPayments.flatMap((p) => {
          const e = expenseOf.get(p.fixedExpenseId)
          if (!e || e.kind !== 'annual' || !isPayable(e, cycle)) return []
          return [{ expenseId: e.id, name: e.name, amount: e.amount, saved: accruedSince(payments, e, current!.id, true), paid: p.paid }]
        })
      : [],
    maturities: accounts.flatMap((a) =>
      (a.subtype === 'installment' || a.subtype === 'deposit') && a.maturityDate ? [{ accountId: a.id, name: a.name, maturityDate: a.maturityDate }] : [],
    ),
    fixedAccountId: fixedAccount?.id ?? null,
    backupBase: settings?.lastBackupAt
      ? { date: todayKST(new Date(settings.lastBackupAt)), never: false }
      : cycles[0]
        ? { date: cycles[0].id, never: true }
        : null,
    installed: isInstalled(),
    dismissed: settings?.dismissedBanners ?? [],
  })

  const rate = current
    ? savingsRate(
        currentDists.flatMap((d) => {
          const a = byId.get(d.accountId)
          if (!a) return []
          const loan = loanOf.get(a.id)
          const principalPart = a.subtype === 'debt' && loan ? (d.checked ? (d.principalPart ?? 0) : applyPayment(loan.principal, loan.rate, d.amount).principalPart) : undefined
          return [{ subtype: a.subtype, amount: d.amount, principalPart }]
        }),
        current.salary,
      )
    : 0

  const sortedDists = [...currentDists].sort((a, b) => (byId.get(a.accountId)?.order ?? 99) - (byId.get(b.accountId)?.order ?? 99))

  return (
    <>
      <h1 className="text-2xl font-bold">조각돈</h1>

      {banners.length > 0 && (
        <div className="flex flex-col gap-2">
          {banners.map((b) => (
            <BannerItem key={b.key} banner={b} onOpen={() => (b.to === '#install' ? setShowInstall(true) : navigate(b.to))} />
          ))}
        </div>
      )}

      <Card className="flex flex-col gap-1">
        <span className="text-stone-600">순자산</span>
        <span className={`text-3xl font-bold ${worth.net < 0 ? 'text-red-700' : ''}`}>{formatWon(worth.net)}</span>
        <span className="text-sm text-stone-500">
          모은 돈 {formatWon(worth.assets)} − 대출 {formatWon(worth.debt)}
        </span>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">통장별 잔액</h2>
        <ul className="divide-y divide-stone-100">
          {accounts.map((a) => (
            <li key={a.id} className="flex min-h-11 items-center justify-between py-1">
              <span>{a.name}</span>
              {a.subtype === 'debt' ? (
                <span className="text-right">
                  <span className="block text-xs text-stone-500">남은 원금</span>
                  <span className="font-semibold text-red-700">{formatWon(loanOf.get(a.id)?.principal ?? 0)}</span>
                </span>
              ) : (
                <span className="font-semibold">{formatWon(a.balance)}</span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {goalCtx && goalCtx.plan.views.length > 0 && (
        <Card>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-semibold">목표 진행률</h2>
            <Link to="/goals" className="text-sm text-emerald-800 underline">
              자세히
            </Link>
          </div>
          {goalCtx.plan.firstShortName && <p className="mb-2 text-sm text-red-700">지금 계획으로는 달성이 어려운 목표가 있어요.</p>}
          <ul className="flex flex-col gap-3">
            {goalCtx.plan.views.map((v) => (
              <li key={v.goal.id} className="flex flex-col gap-1">
                <span className="flex justify-between text-sm">
                  <span>{v.goal.name}</span>
                  <span className="text-stone-500">{v.progress}%</span>
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-stone-100" aria-label={`${v.goal.name} 진행률 ${v.progress}%`}>
                  <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${v.progress}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {current && sortedDists.length > 0 && (
        <Card>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">이번 주기 분배</h2>
            <span className="text-sm text-stone-500">월급 {formatWon(current.salary)}</span>
          </div>
          <Donut
            items={sortedDists.map((d) => ({
              key: d.id,
              label: byId.get(d.accountId)?.name ?? '삭제된 통장',
              value: d.amount,
              ratio: current.salary > 0 ? d.amount / current.salary : 0,
            }))}
          />
          <div className="mt-4 flex items-baseline justify-between rounded-xl bg-emerald-50 px-3 py-2 text-emerald-900">
            <span>이번 주기 저축률</span>
            <span className="text-lg font-bold">{Math.round(rate * 1000) / 10}%</span>
          </div>
          <p className="mt-1 text-xs text-stone-500">적금·예금·투자·비상금에 넣는 돈과 대출 원금 상환분을 월급으로 나눈 값이에요.</p>
        </Card>
      )}

      {showInstall && <InstallSheet onClose={() => setShowInstall(false)} />}
    </>
  )
}
