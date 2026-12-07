import { Button, Card, DateInput, Field, IntInput, MoneyInput, RateInput, TextInput } from '../components/ui'
import { formatWon } from '../lib/money'
import { loanMonthlyPayment, newDraftAccount, SAVING_LABELS, type DraftAccount, type OnboardingDraft, type SavingKind } from './draft'
import type { UpdateDraft } from './OnboardingPage'

const ADD_ORDER: SavingKind[] = ['installment', 'deposit', 'invest', 'emergency', 'debt']

export function AccountCard({ a, onChange, onRemove }: { a: DraftAccount; onChange: (a: DraftAccount) => void; onRemove: () => void }) {
  const set = (patch: Partial<DraftAccount>) => onChange({ ...a, ...patch })
  const isDebt = a.subtype === 'debt'
  const payment = isDebt ? loanMonthlyPayment(a) : null

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-sm font-medium">{SAVING_LABELS[a.subtype]}</span>
        <Button variant="danger" onClick={onRemove}>
          삭제
        </Button>
      </div>

      <Field label={isDebt ? '대출명' : '통장 이름'}>
        <TextInput value={a.name} onChange={(v) => set({ name: v })} placeholder={isDebt ? '예: 학자금 대출' : '예: 여행 적금'} />
      </Field>
      {!isDebt && (
        <Field label="은행·상품명 (선택)">
          <TextInput value={a.productName} onChange={(v) => set({ productName: v })} placeholder="계좌번호는 적지 마세요" />
        </Field>
      )}

      <Field label={isDebt ? '현재 대출 잔액' : '현재 금액'}>
        <MoneyInput value={a.balance} onChange={(v) => set({ balance: v })} />
      </Field>

      {a.subtype !== 'deposit' && a.subtype !== 'free' && (
        <Field
          label={a.subtype === 'invest' ? '기대수익률 (연)' : '연이율'}
          hint={
            a.subtype === 'invest'
              ? '기대수익률은 확정된 수익이 아니에요. 원금 손실이 생길 수 있어요.'
              : a.subtype === 'emergency'
                ? '이자가 없는 통장이면 0을 입력하세요.'
                : undefined
          }
        >
          <RateInput value={a.rate} onChange={(v) => set({ rate: v })} />
        </Field>
      )}

      {(a.subtype === 'deposit' || a.subtype === 'installment') && (
        <Field label={a.subtype === 'deposit' ? '만기일' : '만기일 (선택)'}>
          <DateInput value={a.maturityDate} onChange={(v) => set({ maturityDate: v })} />
        </Field>
      )}

      {isDebt && (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">상환 방식</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['amortized', '원리금균등'],
                  ['fixedAmount', '월 상환액 직접 입력'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => set({ loanMethod: value })}
                  aria-pressed={a.loanMethod === value}
                  className={`min-h-11 rounded-xl border px-2 text-sm ${a.loanMethod === value ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-900' : 'border-stone-300 bg-white'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-sm text-stone-500">
              {a.loanMethod === 'amortized'
                ? '원리금균등: 매달 같은 금액(원금+이자)을 갚는 방식이에요. 앱이 월 상환액을 계산해요.'
                : '학자금 취업후상환, 이자만 내는 기간처럼 정해진 금액이 있을 때 골라요.'}
            </span>
          </div>
          {a.loanMethod === 'amortized' ? (
            <Field label="남은 상환 개월 수">
              <IntInput value={a.loanMonths} onChange={(v) => set({ loanMonths: v })} suffix="개월" placeholder="예: 36" />
            </Field>
          ) : (
            <Field label="월 상환액">
              <MoneyInput value={a.loanMonthlyPayment} onChange={(v) => set({ loanMonthlyPayment: v })} />
            </Field>
          )}
          {a.loanMethod === 'amortized' && payment !== null && (
            <p className="rounded-xl bg-stone-50 p-3 text-sm">
              월 상환액 <strong>{formatWon(payment)}</strong> <span className="text-stone-500">(예상치)</span>
            </p>
          )}
        </>
      )}
    </Card>
  )
}

export default function Step2Assets({ draft, update }: { draft: OnboardingDraft; update: UpdateDraft }) {
  const setAccount = (id: string, next: DraftAccount) =>
    update((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? next : a)) }))
  const remove = (id: string) => update((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }))
  const add = (kind: SavingKind) => update((d) => ({ ...d, accounts: [...d.accounts, newDraftAccount(kind)] }))

  return (
    <>
      <p className="text-stone-600">
        이미 가진 통장이 있으면 지금 잔액과 함께 등록해 주세요. 없으면 비워 두고 <strong>다음</strong>을 누르면 돼요.
      </p>

      <Card className="flex flex-col gap-3">
        <Field label="생활비 통장 현재 잔액" hint="평소 쓰는 통장에 지금 남아 있는 돈이에요. 모르면 비워 두세요.">
          <MoneyInput value={draft.livingBalance} onChange={(v) => update((d) => ({ ...d, livingBalance: v }))} />
        </Field>
      </Card>

      {/* 프리셋이 자동으로 만든 통장은 '지금 가진 돈'이 아니라서 여기 보이지 않는다 */}
      {draft.accounts.filter((a) => !a.auto).map((a) => (
        <AccountCard key={a.id} a={a} onChange={(next) => setAccount(a.id, next)} onRemove={() => remove(a.id)} />
      ))}

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-stone-700">통장 추가</span>
        <div className="flex flex-wrap gap-2">
          {ADD_ORDER.map((kind) => (
            <Button key={kind} variant="secondary" onClick={() => add(kind)}>
              + {SAVING_LABELS[kind]}
            </Button>
          ))}
        </div>
      </div>
    </>
  )
}
