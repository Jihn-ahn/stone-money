// 월급날 화면: 이번 급여 주기 통장별 이체 체크리스트 · 수입 추가·변경 링크, 이번 주기 추가 수입

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Notice } from '../components/ui'
import { db } from '../db/db'
import type { Account, Distribution, PayCycle } from '../db/types'
import { parseDate, todayKST, type DateStr } from '../lib/date'
import { formatWon, withCommas } from '../lib/money'
import { deleteExtraIncome } from '../income/actions'
import { markCyclePreApplied, setDistributionChecked } from './actions'
import { NextPaydaySheet, PaydayChangeSheet } from './PaydaySheets'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

const SUBTYPE_LABELS: Record<Account['subtype'], string> = {
  living: '생활비',
  fixed: '고정비',
  free: '자유',
  installment: '적금',
  deposit: '예금',
  invest: '투자',
  emergency: '비상금',
  debt: '대출 상환',
}

function CheckRow({ d, account, onToggle }: { d: Distribution; account?: Account; onToggle: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
      <input
        type="checkbox"
        className="h-6 w-6 shrink-0 accent-emerald-700"
        checked={d.checked}
        onChange={(e) => onToggle(e.target.checked)}
      />
      <span className="flex flex-1 flex-col">
        <span className={`font-medium ${d.checked ? 'text-stone-400 line-through' : ''}`}>{account?.name ?? '삭제된 통장'}</span>
        <span className="text-xs text-stone-500">
          {account ? SUBTYPE_LABELS[account.subtype] : ''}
          {d.checked && d.preApplied && ' · 이미 나눈 것으로 표시'}
          {d.checked && d.principalPart !== undefined && ` · 이자 ${formatWon(d.interestPart ?? 0)} · 원금 ${formatWon(d.principalPart)}`}
        </span>
      </span>
      <span className={`text-right font-semibold ${d.checked ? 'text-stone-400' : ''}`}>{formatWon(d.amount)}</span>
    </label>
  )
}

export default function PaydayPage() {
  const today = todayKST()
  const [message, setMessage] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'payday' | 'next' | null>(null)

  const data = useLiveQuery(async () => {
    const cycles = await db.payCycles.orderBy('id').toArray()
    const index = cycles.findLastIndex((c) => c.id <= today)
    const current: PayCycle | undefined = cycles[index]
    const previous: PayCycle | undefined = index > 0 ? cycles[index - 1] : undefined
    const ids = [current?.id, previous?.id].filter((x): x is string => !!x)
    const dists = await db.distributions.where('cycleId').anyOf(ids).toArray()
    const accounts = await db.accounts.toArray()
    const rule = (await db.salaryProfile.get('me'))?.history.at(-1)
    const incomes = current ? await db.extraIncomes.where('date').between(current.id, current.endDate, true, true).toArray() : []
    return { current, previous, dists, accounts: new Map(accounts.map((a) => [a.id, a])), rule, incomes }
  }, [today])

  if (!data) return null
  const { current, previous, dists, accounts, rule, incomes } = data
  if (!current) {
    return (
      <>
        <h1 className="text-2xl font-bold">월급날</h1>
        <p className="rounded-2xl bg-white p-4 text-stone-600">이번 주기를 준비하고 있어요.</p>
      </>
    )
  }

  const order = (d: Distribution) => accounts.get(d.accountId)?.order ?? 999
  const currentList = dists.filter((d) => d.cycleId === current.id).sort((a, b) => order(a) - order(b))
  const previousUnchecked = previous ? dists.filter((d) => d.cycleId === previous.id && !d.checked).sort((a, b) => order(a) - order(b)) : []
  const doneCount = currentList.filter((d) => d.checked).length
  const allDone = currentList.length > 0 && doneCount === currentList.length
  const anyRealCheck = currentList.some((d) => d.checked && !d.preApplied)

  const toggle = async (id: string, checked: boolean) => {
    setMessage(await setDistributionChecked(id, checked))
  }

  return (
    <>
      <header>
        <h1 className="text-2xl font-bold">월급날</h1>
        <p className="text-stone-600">
          이번 주기 {short(current.id)} ~ {short(current.endDate)}
        </p>
      </header>

      {previousUnchecked.length > 0 && previous && (
        <Card className="border-2 border-amber-300">
          <h2 className="font-semibold">지난 주기에 체크하지 않은 항목이 있어요</h2>
          <p className="text-sm text-stone-500">
            {short(previous.id)} ~ {short(previous.endDate)}
          </p>
          <div className="divide-y divide-stone-100">
            {previousUnchecked.map((d) => (
              <CheckRow key={d.id} d={d} account={accounts.get(d.accountId)} onToggle={(c) => void toggle(d.id, c)} />
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-baseline justify-between">
          <span className="text-stone-600">이번 주기 월급</span>
          <span className="text-xl font-bold">{formatWon(current.salary)}</span>
        </div>
        <div className="mt-2 flex flex-col">
          <Link to="/payday/salary" className="flex min-h-11 items-center rounded-xl px-4 font-medium text-emerald-800 hover:bg-emerald-50">
            월급 금액 바꾸기 (이번 주기만)
          </Link>
          <Button variant="ghost" className="text-left" onClick={() => setSheet('next')}>
            다음 월급일 조정 (이번만)
          </Button>
          <Button variant="ghost" className="text-left" onClick={() => setSheet('payday')}>
            월급일 변경
          </Button>
          <Link to="/income/change" className="flex min-h-11 items-center rounded-xl px-4 font-medium text-emerald-800 hover:bg-emerald-50">
            수입 변경 (앞으로 계속 바뀌는 월급)
          </Link>
          <Link to="/income/new" className="flex min-h-11 items-center rounded-xl px-4 font-medium text-emerald-800 hover:bg-emerald-50">
            수입 추가 (성과급·부수입 등)
          </Link>
        </div>
      </Card>

      {current.isFirst && !allDone && !anyRealCheck && (
        <Card className="bg-sky-50 text-sky-950">
          <p className="text-sm">
            이번 달 월급을 이미 통장별로 나눴다면 아래 버튼을 눌러 주세요. 처음에 입력한 잔액은 그대로 두고 완료로 표시해요.
          </p>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => void markCyclePreApplied(current.id)}>
            이번 달은 이미 나눴어요
          </Button>
        </Card>
      )}

      <Card>
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="font-semibold">통장별로 이체해 주세요</h2>
          <span className="text-sm text-stone-500">
            {doneCount} / {currentList.length} 완료
          </span>
        </div>
        <p className="text-sm text-stone-500">은행 앱에서 이체한 뒤 체크하면 통장 잔액에 반영돼요. 실수로 체크했다면 다시 눌러 취소할 수 있어요.</p>
        <div className="mt-2 divide-y divide-stone-100">
          {currentList.map((d) => (
            <CheckRow key={d.id} d={d} account={accounts.get(d.accountId)} onToggle={(c) => void toggle(d.id, c)} />
          ))}
        </div>
      </Card>

      {incomes.length > 0 && (
        <Card>
          <h2 className="mb-1 font-semibold">이번 주기 추가 수입</h2>
          <ul className="divide-y divide-stone-100">
            {incomes.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                <span className="flex flex-col">
                  <span>{e.memo ?? '추가 수입'}</span>
                  <span className="text-sm text-stone-500">
                    {short(e.date)} · {e.splits.map((s) => `${accounts.get(s.accountId)?.name ?? '삭제된 통장'} ${withCommas(s.amount)}원`).join(', ')}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="font-semibold text-emerald-800">+{formatWon(e.amount)}</span>
                  <Button variant="danger" className="px-2" onClick={() => confirm('이 수입 기록을 지울까요? 통장 잔액도 되돌려요.') && void deleteExtraIncome(e.id)}>
                    지우기
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {message && <Notice items={[message]} />}

      {sheet === 'payday' && rule && (
        <PaydayChangeSheet cycle={{ start: current.id, end: current.endDate }} today={today} rule={rule} onClose={() => setSheet(null)} />
      )}
      {sheet === 'next' && <NextPaydaySheet cycle={{ start: current.id, end: current.endDate }} today={today} onClose={() => setSheet(null)} />}

      {allDone && (
        <Card className="bg-emerald-50 text-center text-emerald-900">
          <p className="text-lg font-bold">이번 달 월급 정리 완료!</p>
          <p className="text-sm">내 몫을 잘 새겨 두었어요.</p>
        </Card>
      )}
    </>
  )
}
