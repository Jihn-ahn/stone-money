// 설정 > 통장 관리: 통장 목록(▲▼ 순서), 정보 수정, 삭제, 추가

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, DateInput, Field, Notice, RateInput, Sheet, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Account } from '../db/types'
import { formatWon } from '../lib/money'
import { todayKST } from '../lib/date'
import { checkAccount, newDraftAccount, SAVING_LABELS, type DraftAccount, type DraftKind } from '../onboarding/draft'
import { AccountCard } from '../onboarding/Step2Assets'
import { addAccount, deleteAccount, moveAccount, updateAccount } from './actions'
import { ensureDebtGoals } from '../goals/actions'

const LABELS: Record<Account['subtype'], string> = { living: '생활비', fixed: '고정비', ...SAVING_LABELS }
const ADD_KINDS: DraftKind[] = ['free', 'installment', 'deposit', 'invest', 'emergency', 'debt']

function EditSheet({ account, cycleId, onClose }: { account: Account; cycleId: string | null; onClose: () => void }) {
  const [name, setName] = useState(account.name)
  const [productName, setProductName] = useState(account.productName ?? '')
  const [rate, setRate] = useState<number | null>(account.rate)
  const [maturityDate, setMaturityDate] = useState(account.maturityDate ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const showRate = !['living', 'fixed', 'free', 'deposit'].includes(account.subtype)
  const showMaturity = account.subtype === 'deposit' || account.subtype === 'installment'

  return (
    <Sheet title={`${LABELS[account.subtype]} 통장 수정`} onClose={onClose}>
      <Field label="이름">
        <TextInput value={name} onChange={setName} />
      </Field>
      {account.subtype !== 'debt' && (
        <Field label="은행·상품명 (선택)">
          <TextInput value={productName} onChange={setProductName} placeholder="계좌번호는 적지 마세요" />
        </Field>
      )}
      {showRate && (
        <Field label={account.subtype === 'invest' ? '기대수익률 (연)' : '연이율'}>
          <RateInput value={rate} onChange={setRate} />
        </Field>
      )}
      {showMaturity && (
        <Field label="만기일">
          <DateInput value={maturityDate} onChange={setMaturityDate} />
        </Field>
      )}
      <p className="text-sm text-stone-500">잔액은 여기서 바꾸지 않아요. 은행 앱과 다르면 [실제 잔액 맞추기]를 써 주세요.</p>
      {error && <Notice items={[error]} />}
      <Button
        disabled={!name.trim()}
        onClick={() =>
          void updateAccount(account.id, {
            name: name.trim(),
            productName: productName.trim() || undefined,
            rate: rate ?? 0,
            maturityDate: maturityDate || undefined,
          }).then(onClose)
        }
      >
        저장하기
      </Button>
      {account.deletable &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3">
            <p className="text-red-900">
              {account.name}을 지울까요? 되돌릴 수 없어요.
              {account.balance > 0 && ` 앱에 기록된 잔액 ${formatWon(account.balance)}도 함께 사라져요.`}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                그대로 두기
              </Button>
              <Button
                variant="danger"
                className="border border-red-300 bg-white"
                onClick={() =>
                  void deleteAccount(account.id, cycleId).then((p) => {
                    if (p) {
                      setError(p)
                      setConfirmDelete(false)
                    } else onClose()
                  })
                }
              >
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            이 통장 지우기
          </Button>
        ))}
    </Sheet>
  )
}

function AddSheet({ kind, onClose }: { kind: DraftKind; onClose: () => void }) {
  const [draft, setDraft] = useState<DraftAccount>(() => newDraftAccount(kind))
  const issues = checkAccount(draft)
  return (
    <Sheet title={`${SAVING_LABELS[kind]} 통장 추가`} onClose={onClose}>
      <AccountCard a={draft} onChange={setDraft} onRemove={onClose} />
      <Notice items={issues} />
      <Button disabled={issues.length > 0} onClick={() => void addAccount(draft).then(ensureDebtGoals).then(onClose)}>
        추가하기
      </Button>
      <p className="text-sm text-stone-500">추가한 통장은 분배 금액이 0원이에요. 분배 설정에서 매달 넣을 금액을 정해 주세요.</p>
    </Sheet>
  )
}

export default function AccountsPage() {
  const today = todayKST()
  const [editing, setEditing] = useState<Account | null>(null)
  const [adding, setAdding] = useState<DraftKind | null>(null)
  const data = useLiveQuery(async () => {
    const accounts = (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active')
    const loans = await db.loans.toArray()
    const cycleId = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1)?.id ?? null
    return { accounts, principal: new Map(loans.map((l) => [l.accountId, l.principal])), cycleId }
  }, [today])
  if (!data) return null
  const { accounts, principal, cycleId } = data

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">통장 관리</h1>
      <p className="text-sm text-stone-500">통장을 누르면 이름·이율 등을 바꾸거나 지울 수 있어요. ▲▼로 순서를 바꿔요(월급날·분배 설정에 이 순서로 보여요).</p>

      <Card>
        <ul className="divide-y divide-stone-100">
          {accounts.map((a, i) => (
            <li key={a.id} className="flex items-center gap-2 py-1">
              <button type="button" className="flex min-h-12 flex-1 flex-col items-start text-left" onClick={() => setEditing(a)}>
                <span className="font-medium">{a.name}</span>
                <span className="text-sm text-stone-500">
                  {LABELS[a.subtype]} · {a.subtype === 'debt' ? `남은 원금 ${formatWon(principal.get(a.id) ?? 0)}` : formatWon(a.balance)}
                </span>
              </button>
              <Button variant="ghost" className="w-11 px-0" disabled={i === 0} onClick={() => void moveAccount(a.id, -1)}>
                <span aria-hidden>▲</span>
                <span className="sr-only">{`${a.name} 위로`}</span>
              </Button>
              <Button variant="ghost" className="w-11 px-0" disabled={i === accounts.length - 1} onClick={() => void moveAccount(a.id, 1)}>
                <span aria-hidden>▼</span>
                <span className="sr-only">{`${a.name} 아래로`}</span>
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-stone-700">통장 추가</span>
        <div className="flex flex-wrap gap-2">
          {ADD_KINDS.map((k) => (
            <Button key={k} variant="secondary" onClick={() => setAdding(k)}>
              + {SAVING_LABELS[k]}
            </Button>
          ))}
        </div>
      </div>

      {editing && <EditSheet key={editing.id} account={editing} cycleId={cycleId} onClose={() => setEditing(null)} />}
      {adding && <AddSheet key={adding} kind={adding} onClose={() => setAdding(null)} />}
    </>
  )
}
