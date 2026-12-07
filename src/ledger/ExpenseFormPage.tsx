// 지출 기록 / 수정·삭제: #/ledger/new?a=통장, #/ledger/:id

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, Card, DateInput, Field, MoneyInput, Notice, Select, TextInput, Toggle } from '../components/ui'
import { db } from '../db/db'
import type { Account, Category, Transaction } from '../db/types'
import { todayKST } from '../lib/date'
import { formatWon } from '../lib/money'
import { deleteExpense, saveExpense } from './actions'
import { EmergencySheet } from './EmergencySheet'

export default function ExpenseFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const data = useLiveQuery(async () => {
    const accounts = (await db.accounts.orderBy('order').toArray()).filter(
      (a) => a.status === 'active' && (a.subtype === 'living' || a.subtype === 'free'),
    )
    const categories = await db.categories.orderBy('order').toArray()
    const editing = id && id !== 'new' ? ((await db.transactions.get(id)) ?? null) : null
    return { accounts, categories, editing }
  }, [id])

  if (!data) return null
  if (id && id !== 'new' && !data.editing) return <p className="rounded-2xl bg-white p-4">지출 기록을 찾을 수 없어요.</p>
  return <ExpenseForm key={id ?? 'new'} {...data} defaultAccountId={params.get('a')} />
}

function ExpenseForm({
  accounts,
  categories,
  editing,
  defaultAccountId,
}: {
  accounts: Account[]
  categories: Category[]
  editing: Transaction | null
  defaultAccountId: string | null
}) {
  const navigate = useNavigate()
  const firstAccount = accounts.find((a) => a.id === defaultAccountId)?.id ?? accounts[0]?.id ?? ''
  const [accountId, setAccountId] = useState(editing?.accountId ?? firstAccount)
  const [amount, setAmount] = useState<number | null>(editing?.amount ?? null)
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? categories[0]?.id ?? '')
  const [date, setDate] = useState(editing?.date ?? todayKST())
  const [memo, setMemo] = useState(editing?.memo ?? '')
  const [credit, setCredit] = useState(editing?.payMethod === 'credit')
  const [shortfall, setShortfall] = useState(0)
  const [showEmergency, setShowEmergency] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const account = accounts.find((a) => a.id === accountId)
  const valid = !!account && !!categoryId && amount !== null && amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date)
  const back = () => navigate(`/ledger?a=${accountId}`)

  const save = async () => {
    if (!valid) return
    const short = await saveExpense(
      { accountId, categoryId, amount, date, memo: memo.trim() || undefined, payMethod: credit ? 'credit' : 'cash' },
      editing?.id,
    )
    if (short) setShortfall(short)
    else back()
  }

  return (
    <>
      <Link to={`/ledger?a=${accountId}`} className="text-emerald-800">
        ← 가계부
      </Link>
      <h1 className="text-2xl font-bold">{editing ? '지출 고치기' : '지출 기록하기'}</h1>

      <Card className="flex flex-col gap-4">
        <Field label="금액">
          <MoneyInput
            value={amount}
            onChange={(v) => {
              setAmount(v)
              setShortfall(0)
            }}
          />
        </Field>
        <Field label="어느 통장에서" hint={account ? `지금 잔액 ${formatWon(account.balance + (editing?.accountId === account.id ? editing.amount : 0))}` : undefined}>
          <Select
            value={accountId}
            onChange={(v) => {
              setAccountId(v)
              setShortfall(0)
            }}
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">카테고리</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(c.id)}
                aria-pressed={c.id === categoryId}
                className={`min-h-11 rounded-full border px-4 text-base ${
                  c.id === categoryId ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-300 bg-white text-stone-700'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <Field label="날짜">
          <DateInput value={date} onChange={setDate} />
        </Field>
        <Field label="메모 (선택)">
          <TextInput value={memo} onChange={setMemo} placeholder="예: 점심, 택시" />
        </Field>
        <div>
          <Toggle label="신용카드로 결제했어요" checked={credit} onChange={setCredit} />
          <p className="text-sm text-stone-500">카드로 쓴 돈도 쓴 날짜에 기록해요. 카드 대금이 빠져나가는 날에는 따로 적지 않아요(두 번 빠지지 않게).</p>
        </div>
      </Card>

      {shortfall > 0 && (
        <Card className="flex flex-col gap-2 border-2 border-amber-300">
          <p className="font-semibold">잔액이 {formatWon(shortfall)} 부족해요.</p>
          <p className="text-sm text-stone-600">통장 잔액은 마이너스가 될 수 없어요. 금액을 줄이거나 비상금에서 가져와 주세요.</p>
          <Button variant="secondary" onClick={() => setShowEmergency(true)}>
            비상금에서 가져오기
          </Button>
        </Card>
      )}

      <Button className="w-full" disabled={!valid} onClick={() => void save()}>
        저장하기
      </Button>

      {editing &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-red-50 p-4">
            <p className="text-red-900">이 지출을 지울까요? 통장 잔액에 {formatWon(editing.amount)}이 다시 더해져요.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                그대로 두기
              </Button>
              <Button variant="danger" className="border border-red-300 bg-white" onClick={() => void deleteExpense(editing.id).then(back)}>
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            이 지출 지우기
          </Button>
        ))}

      {!valid && amount !== null && amount <= 0 && <Notice items={['금액을 입력해 주세요.']} />}

      {showEmergency && account && (
        <EmergencySheet
          toAccount={account}
          suggested={shortfall}
          onClose={() => setShowEmergency(false)}
          onDone={() => {
            setShowEmergency(false)
            setShortfall(0)
          }}
        />
      )}
    </>
  )
}
