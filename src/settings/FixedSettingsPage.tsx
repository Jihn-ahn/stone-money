// 설정 > 고정비·연간 지출 관리: 항목 추가·수정·삭제. 이번 주기 안 낸 항목에 바로 반영, 분배 금액은 다음 주기에 자동 조정

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Field, IntInput, MoneyInput, Notice, Select, Sheet, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { FixedExpense } from '../db/types'
import { entryAt } from '../lib/cycles'
import { todayKST } from '../lib/date'
import { checkFixedItem } from '../lib/fixedSettings'
import { formatWon } from '../lib/money'
import type { Cycle } from '../lib/payCycle'
import { deleteFixedExpense, saveFixedExpense, type FixedInput } from './actions'

const QUICK: Record<FixedExpense['kind'], string[]> = {
  monthly: ['주거비', '통신비', '구독료', '보험', '교통비'],
  annual: ['자동차보험', '명절', '경조사 예비비'],
  lumpSum: [],
}
const KIND_LABEL: Record<FixedExpense['kind'], string> = { monthly: '매달 고정비', annual: '연간 지출', lumpSum: '고정비 합계' }
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}월` }))

function ItemSheet({ cycle, kind, editing, onClose }: { cycle: Cycle | null; kind: FixedExpense['kind']; editing: FixedExpense | null; onClose: () => void }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [amount, setAmount] = useState<number | null>(editing?.amount ?? null)
  const [dueDay, setDueDay] = useState<number | null>(editing?.dueDay ?? null)
  const [dueMonth, setDueMonth] = useState<number | null>(editing?.dueMonth ?? null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = { kind, name, amount, dueDay, dueMonth }
  const issues = checkFixedItem(input)

  const save = () => {
    const record: FixedInput = {
      kind,
      name: name.trim(),
      amount: amount ?? 0,
      dueDay: kind === 'monthly' ? (dueDay ?? undefined) : undefined,
      dueMonth: kind === 'annual' ? (dueMonth ?? undefined) : undefined,
    }
    void saveFixedExpense(cycle, record, editing?.id).then((p) => (p ? setError(p) : onClose()))
  }

  return (
    <Sheet title={`${KIND_LABEL[kind]} ${editing ? '수정' : '추가'}`} onClose={onClose}>
      {QUICK[kind].length > 0 && !editing && (
        <div className="flex flex-wrap gap-2">
          {QUICK[kind].map((q) => (
            <Button key={q} variant="secondary" onClick={() => setName(q)}>
              {q}
            </Button>
          ))}
        </div>
      )}
      <Field label="항목명">
        <TextInput value={name} onChange={setName} />
      </Field>
      <Field label={kind === 'annual' ? '한 번에 내는 금액 (1년)' : '금액'}>
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      {kind === 'monthly' && (
        <Field label="납부일" hint="31일처럼 없는 날짜는 그달 마지막 날로 봐요.">
          <IntInput value={dueDay} onChange={setDueDay} suffix="일" />
        </Field>
      )}
      {kind === 'annual' && (
        <Field label="납부월" hint="납부월까지 매달 나눠서 고정비 통장에 모아요.">
          <Select value={dueMonth} onChange={setDueMonth} options={MONTH_OPTIONS} />
        </Field>
      )}
      <Notice items={error ? [error] : []} />
      <Button disabled={issues.length > 0} onClick={save}>
        저장하기
      </Button>
      {editing &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3">
            <p className="text-red-900">{editing.name}을 지울까요? 이미 낸 기록은 통장 잔액에 그대로 남아요.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                그대로 두기
              </Button>
              <Button variant="danger" className="border border-red-300 bg-white" onClick={() => void deleteFixedExpense(cycle, editing.id).then(onClose)}>
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            이 항목 지우기
          </Button>
        ))}
    </Sheet>
  )
}

export default function FixedSettingsPage() {
  const today = todayKST()
  const [sheet, setSheet] = useState<{ kind: FixedExpense['kind']; editing: FixedExpense | null } | null>(null)
  const data = useLiveQuery(async () => {
    const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1)
    const cycle: Cycle | null = current ? { start: current.id, end: current.endDate } : null
    const expenses = await db.fixedExpenses.orderBy('order').toArray()
    const payments = cycle ? await db.fixedPayments.where('cycleId').equals(cycle.start).toArray() : []
    const profile = await db.salaryProfile.get('me')
    return {
      cycle,
      expenses,
      planned: new Map(payments.map((p) => [p.fixedExpenseId, p.plannedAmount])),
      total: payments.filter((p) => expenses.some((e) => e.id === p.fixedExpenseId)).reduce((s, p) => s + p.plannedAmount, 0),
      netPay: profile && cycle ? entryAt(profile.history, cycle.start).netPay : 0,
    }
  }, [today])
  if (!data) return null
  const { cycle, expenses, planned, total, netPay } = data

  const section = (kind: FixedExpense['kind']) => {
    const items = expenses.filter((e) => e.kind === kind)
    if (kind === 'lumpSum' && items.length === 0) return null
    return (
      <section key={kind} className="flex flex-col gap-2">
        <h2 className="font-semibold">{KIND_LABEL[kind]}</h2>
        {kind === 'lumpSum' && <p className="text-sm text-stone-500">처음에 합계로만 적었어요. 항목을 나눠 적었다면 이 줄은 지워 주세요.</p>}
        {items.length > 0 && (
          <Card>
            <ul className="divide-y divide-stone-100">
              {items.map((e) => (
                <li key={e.id}>
                  <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 py-1 text-left" onClick={() => setSheet({ kind, editing: e })}>
                    <span className="flex flex-col">
                      <span className="font-medium">{e.name}</span>
                      <span className="text-sm text-stone-500">
                        {kind === 'monthly' && `매달 ${e.dueDay}일`}
                        {kind === 'annual' && `${e.dueMonth}월 · 이번 주기 ${formatWon(planned.get(e.id) ?? 0)} 모으기`}
                        {kind === 'lumpSum' && '매달'}
                      </span>
                    </span>
                    <span className="font-medium">{formatWon(e.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {kind !== 'lumpSum' && (
          <Button variant="secondary" onClick={() => setSheet({ kind, editing: null })}>
            + {KIND_LABEL[kind]} 추가
          </Button>
        )}
      </section>
    )
  }

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">고정비·연간 지출 관리</h1>

      <Card className="flex flex-col gap-1">
        <div className="flex justify-between">
          <span className="text-stone-600">이번 주기 고정비 합계</span>
          <span className="font-bold">{formatWon(total)}</span>
        </div>
        <div className="flex justify-between text-sm text-stone-500">
          <span>월 실수령액</span>
          <span>{formatWon(netPay)}</span>
        </div>
      </Card>
      <Notice
        tone="info"
        items={['바꾼 내용은 이번 주기에 아직 안 낸 항목에 바로 반영돼요.', '고정비 통장 분배 금액은 다음 월급날에 새 합계로 자동으로 맞춰져요.']}
      />

      {section('monthly')}
      {section('annual')}
      {section('lumpSum')}

      {sheet && <ItemSheet key={sheet.editing?.id ?? sheet.kind} cycle={cycle} kind={sheet.kind} editing={sheet.editing} onClose={() => setSheet(null)} />}
    </>
  )
}
