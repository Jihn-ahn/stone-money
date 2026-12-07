// 통장 상세: 잔액·예상치, [실제 잔액 맞추기]/[평가액 업데이트], 비상금 쓰기, 대출 상환 현황·추가 상환·매달 더 갚기 계산, 최근 기록

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button, Card, Field, MoneyInput, Notice, Select, Sheet, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Account, Loan } from '../db/types'
import { entryAt } from '../lib/cycles'
import { parseDate, todayKST, yearMonthLabel, type DateStr } from '../lib/date'
import type { TransferKind } from '../lib/ledger'
import { formatWon, withCommas } from '../lib/money'
import { refillPlan } from '../lib/income'
import { extraRepaymentOptions, monthlyExtraEffect } from '../lib/loan'
import { loanProgress, savingEstimate } from '../lib/savings'
import { repayExtra, setActualBalance, setActualPrincipal, withdrawEmergency } from '../ledger/actions'
import { SAVING_LABELS } from '../onboarding/draft'

const KIND_LABEL: Record<TransferKind, string> = {
  maturity: '만기 후 옮기기',
  emergency: '비상금 쓰기',
  closing: '남은 생활비 옮기기',
  extraRepayment: '추가 상환',
  adjust: '잔액 맞추기',
}
const md = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}/${day}`
}

function AdjustSheet({ title, hint, current, onSave, onClose }: { title: string; hint: string; current: number; onSave: (v: number) => Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState<number | null>(current)
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="text-sm text-stone-600">{hint}</p>
      <p className="text-sm">지금 앱의 금액: {formatWon(current)}</p>
      <Field label="실제 금액">
        <MoneyInput value={value} onChange={setValue} />
      </Field>
      <Button disabled={value === null} onClick={() => void onSave(value ?? 0).then(onClose)}>
        맞추기
      </Button>
    </Sheet>
  )
}

function EmergencyUseSheet({ from, onClose }: { from: Account; onClose: () => void }) {
  const targets = useLiveQuery(async () => (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && (a.subtype === 'living' || a.subtype === 'free')))
  const [toId, setToId] = useState<string | null>(null)
  const [amount, setAmount] = useState<number | null>(null)
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [used, setUsed] = useState<number | null>(null)
  const monthly = useLiveQuery(async () => (await db.allocationRules.orderBy('effectiveFrom').last())?.items.find((i) => i.accountId === from.id)?.amount ?? 0)
  if (!targets) return null
  if (used !== null) {
    const plan = refillPlan(used, monthly ?? 0)
    return (
      <Sheet title="비상금 쓰기" onClose={onClose}>
        <p>{formatWon(used)}을 옮겼어요. 은행 앱에서도 같은 금액을 옮겨 주세요.</p>
        <Notice tone="info" items={[`다시 채우려면 월 ${withCommas(plan.perMonth)}원씩 ${plan.months}개월이면 돼요.`]} />
        <p className="text-sm text-stone-500">{monthly ? '지금 매달 비상금에 넣는 금액 기준이에요.' : '6개월에 나눠 채우는 기준이에요. 분배 설정에서 비상금 금액을 정할 수 있어요.'}</p>
        <Button onClick={onClose}>확인</Button>
      </Sheet>
    )
  }
  const to = targets.find((a) => a.id === toId) ?? targets[0]
  return (
    <Sheet title="비상금 쓰기" onClose={onClose}>
      <p className="text-sm text-stone-600">
        {from.name} 잔액 {formatWon(from.balance)}에서 입출금 통장으로 옮겨요.
      </p>
      <Field label="옮길 금액">
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      <Field label="사유 (선택)">
        <TextInput value={memo} onChange={setMemo} placeholder="예: 병원비" />
      </Field>
      {to && (
        <Field label="받을 통장">
          <Select value={to.id} onChange={setToId} options={targets.map((a) => ({ value: a.id, label: a.name }))} />
        </Field>
      )}
      {error && <Notice items={[error]} />}
      <Button
        disabled={!amount || !to}
        onClick={() =>
          void withdrawEmergency(from.id, to!.id, amount ?? 0, todayKST(), memo.trim()).then((p) => (p ? setError(p) : setUsed(amount ?? 0)))
        }
      >
        옮기기
      </Button>
      <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 옮겨 주세요.</p>
    </Sheet>
  )
}


function ExtraRepaySheet({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const sources = useLiveQuery(async () => (await db.accounts.orderBy('order').toArray()).filter((a) => a.status === 'active' && a.subtype !== 'debt' && a.subtype !== 'fixed'))
  const [amount, setAmount] = useState<number | null>(null)
  const [fromId, setFromId] = useState<string | null>(null)
  const [option, setOption] = useState<'shortenTerm' | 'lowerPayment'>('shortenTerm')
  const [error, setError] = useState<string | null>(null)
  if (!sources) return null
  const source = fromId ?? sources.find((a) => a.subtype === 'living')?.id ?? ''
  const extra = Math.min(amount ?? 0, loan.principal)
  const opts = extra > 0 ? extraRepaymentOptions(loan.principal, loan.rate, loan.monthlyPayment, extra) : null
  const choices = opts
    ? ([
        ['shortenTerm', '기간 단축', `${opts.shortenTerm.monthsSaved}개월 빨리 끝나요 (남은 ${opts.shortenTerm.newMonths}개월)`, opts.shortenTerm.interestSaved],
        ['lowerPayment', '월 상환액 감소', `월 ${withCommas(loan.monthlyPayment)}원 → ${withCommas(opts.lowerPayment.newPayment)}원`, opts.lowerPayment.interestSaved],
      ] as const)
    : []
  return (
    <Sheet title="추가 상환" onClose={onClose}>
      <p className="text-sm text-stone-600">남은 원금 {formatWon(loan.principal)}에서 바로 빼요.</p>
      <Field label="추가로 갚을 금액">
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      <Field label="어디서 낸 돈인가요?">
        <Select
          value={source}
          onChange={setFromId}
          options={[...sources.map((a) => ({ value: a.id, label: `${a.name} (잔액 ${withCommas(a.balance)}원)` })), { value: '', label: '앱에 없는 돈 (보너스 등)' }]}
        />
      </Field>
      {extra > 0 && !opts && <Notice items={['지금 월 상환액으로는 이자도 다 못 갚아서 비교할 수 없어요. 원금에서 빼는 것만 기록해요.']} />}
      {choices.length > 0 && (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="갚은 뒤 어떻게 할까요?">
          <p className="font-semibold">갚은 뒤 어떻게 할까요?</p>
          {choices.map(([key, title, effect, saved]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-label={title}
              aria-checked={option === key}
              onClick={() => setOption(key)}
              className={`flex flex-col rounded-xl border p-3 text-left ${option === key ? 'border-emerald-700 bg-emerald-50' : 'border-stone-200 bg-white'}`}
            >
              <span className="font-semibold">{title}</span>
              <span className="text-sm">{effect}</span>
              <span className="text-sm text-emerald-800">이자 {formatWon(saved)} 아껴요</span>
            </button>
          ))}
          {option === 'lowerPayment' && <p className="text-sm text-stone-500">다음 월급부터 대출 배분액이 줄고, 줄어든 만큼 생활비 통장으로 가요.</p>}
        </div>
      )}
      <Notice tone="info" items={['중도상환수수료는 계산하지 않았어요. 은행에 꼭 확인해 주세요.']} />
      {error && <Notice items={[error]} />}
      <Button
        disabled={extra <= 0}
        onClick={() => void repayExtra(loan.accountId, source || null, amount ?? 0, option, todayKST()).then((p) => (p ? setError(p) : onClose()))}
      >
        추가 상환 기록하기
      </Button>
      <p className="text-sm text-stone-500">은행 앱에서도 같은 금액을 갚아 주세요.</p>
    </Sheet>
  )
}

function MonthlyExtraCard({ loan }: { loan: Loan }) {
  const [extra, setExtra] = useState<number | null>(null)
  const r = extra && extra > 0 ? monthlyExtraEffect(loan.principal, loan.rate, loan.monthlyPayment, extra) : null
  return (
    <Card className="flex flex-col gap-2">
      <p className="font-semibold">매달 더 갚는다면?</p>
      <Field label="매달 더 갚을 금액">
        <MoneyInput value={extra} onChange={setExtra} />
      </Field>
      {r && (
        <p className="text-sm">
          {r.monthsSaved !== null && r.interestSaved !== null
            ? `매달 ${withCommas(extra ?? 0)}원 더 갚으면 ${r.monthsSaved}개월 빨리 끝나고(${r.months}개월) 이자 ${withCommas(r.interestSaved)}원을 아껴요.`
            : `매달 ${withCommas(extra ?? 0)}원 더 갚으면 ${r.months}개월 뒤에 다 갚아요.`}
        </p>
      )}
      <p className="text-sm text-stone-500">계산만 해 보는 곳이에요. 실제로 바꾸려면 분배 설정에서 대출 금액을 올려 주세요.</p>
    </Card>
  )
}

/** 통장이 바뀌면 열려 있던 창 등 화면 상태를 처음부터 (같은 화면을 다른 통장으로 다시 쓸 때) */
export default function AccountDetailPage() {
  const { id = '' } = useParams()
  return <AccountDetail key={id} id={id} />
}

function AccountDetail({ id }: { id: string }) {
  const today = todayKST()
  const [sheet, setSheet] = useState<'adjust' | 'emergency' | 'extra' | null>(null)
  const data = useLiveQuery(async () => {
    const account = await db.accounts.get(id)
    if (!account) return null
    const loan = (await db.loans.get(id)) ?? null
    const rules = await db.allocationRules.toArray()
    const monthly = rules.length ? (entryAt(rules, today).items.find((i) => i.accountId === id)?.amount ?? 0) : 0
    const dists = (await db.distributions.where('accountId').equals(id).toArray()).filter((d) => d.checked && !d.preApplied)
    const transfers = (await db.transfers.toArray()).filter((t) => t.toAccountId === id || t.fromAccountId === id)
    const records = [
      ...dists.map((d) => ({ key: d.id, date: d.cycleId, label: '월급날 이체', amount: loan ? -(d.principalPart ?? 0) : d.amount, note: loan ? `이자 ${withCommas(d.interestPart ?? 0)}원 포함 ${withCommas(d.amount)}원 상환` : undefined })),
      ...transfers.map((t) => ({
        key: t.id,
        date: t.date,
        label: t.memo ? `${KIND_LABEL[t.kind]} · ${t.memo}` : KIND_LABEL[t.kind],
        amount: loan && t.kind === 'extraRepayment' ? -t.amount : t.toAccountId === id ? t.amount : -t.amount,
        note: undefined,
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 20)
    return { account, loan, monthly, records }
  }, [id, today])
  if (data === undefined) return null
  if (data === null) return <p className="rounded-2xl bg-white p-4">통장을 찾을 수 없어요.</p>
  const { account, loan, monthly, records } = data
  const est = loan ? null : savingEstimate(account, monthly, today)
  const lp = loan ? loanProgress(loan, today) : null
  const label = SAVING_LABELS[account.subtype as keyof typeof SAVING_LABELS] ?? ''
  const isInvest = account.subtype === 'invest'

  return (
    <>
      <Link to="/goals" className="text-emerald-800">
        ← 목표·통장
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{account.name}</h1>
        <p className="text-stone-500">
          {label}
          {account.productName ? ` · ${account.productName}` : ''}
          {account.rate > 0 ? ` · ${isInvest ? '기대수익률' : '연이율'} ${account.rate}%` : ''}
          {account.status === 'matured' ? ' · 만기 완료' : ''}
        </p>
      </div>

      {loan && lp ? (
        <Card className="flex flex-col gap-2">
          <div className="flex justify-between">
            <span className="text-stone-600">남은 원금</span>
            <span className="text-xl font-bold">{formatWon(loan.principal)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-stone-100" aria-label={`${lp.progress}% 갚음`}>
            <div className="h-full rounded-full bg-emerald-600" style={{ width: `${lp.progress}%` }} />
          </div>
          <span className="text-sm text-stone-500">
            시작 원금 {formatWon(loan.startPrincipal)} 중 {lp.progress}% 갚았어요
          </span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-500">지금까지 갚은 원금</dt>
            <dd className="text-right">{formatWon(loan.totalPrincipalPaid)}</dd>
            <dt className="text-stone-500">낸 이자 합계</dt>
            <dd className="text-right">{formatWon(loan.totalInterestPaid)}</dd>
            <dt className="text-stone-500">월 상환액</dt>
            <dd className="text-right">{formatWon(loan.monthlyPayment)}</dd>
            <dt className="text-stone-500">예상 완납</dt>
            <dd className="text-right">{lp.payoffDate ? `${yearMonthLabel(lp.payoffDate)} (${lp.payoffMonths}개월 뒤)` : '지금 상환액으로는 계산할 수 없어요'}</dd>
            {lp.futureInterest !== null && lp.futureInterest > 0 && (
              <>
                <dt className="text-stone-500">앞으로 낼 이자(예상)</dt>
                <dd className="text-right">{formatWon(lp.futureInterest)}</dd>
              </>
            )}
          </dl>
        </Card>
      ) : (
        <Card className="flex flex-col gap-2">
          <div className="flex justify-between">
            <span className="text-stone-600">{isInvest ? '평가액' : '잔액'}</span>
            <span className="text-xl font-bold">{formatWon(account.balance)}</span>
          </div>
          {monthly > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-stone-500">매달 넣는 돈</span>
              <span>{formatWon(monthly)}</span>
            </div>
          )}
          {account.maturityDate && (
            <div className="flex justify-between text-sm">
              <span className="text-stone-500">만기일</span>
              <span>{account.maturityDate}</span>
            </div>
          )}
          {est && (
            <div className="flex justify-between text-sm">
              <span className="text-stone-500">{est.label}</span>
              <span>{formatWon(est.amount)}</span>
            </div>
          )}
          {est && <p className="text-sm text-stone-500">세금(이자소득세 15.4%)을 떼기 전 금액이에요.</p>}
        </Card>
      )}

      {loan && loan.principal > 0 && account.status === 'active' && <MonthlyExtraCard loan={loan} />}

      {isInvest && <Notice items={['기대수익률은 확정된 수익이 아니에요. 원금 손실이 생길 수 있어요.']} />}

      {account.status === 'active' && (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => setSheet('adjust')}>
            {isInvest ? '평가액 업데이트' : '실제 잔액 맞추기'}
          </Button>
          {account.subtype === 'emergency' && (
            <Button variant="secondary" disabled={account.balance <= 0} onClick={() => setSheet('emergency')}>
              비상금 쓰기
            </Button>
          )}
          {loan && loan.principal > 0 && (
            <Button variant="secondary" onClick={() => setSheet('extra')}>
              추가 상환
            </Button>
          )}
          {(account.subtype === 'installment' || account.subtype === 'deposit') && (
            <Link
              to={`/accounts/${account.id}/mature`}
              className="flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 font-medium text-stone-800 hover:bg-stone-50"
            >
              만기 후 옮기기
            </Link>
          )}
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">최근 기록</h2>
        {records.length === 0 ? (
          <p className="text-sm text-stone-500">아직 기록이 없어요. 월급날 이체를 체크하면 여기에 쌓여요.</p>
        ) : (
          <Card>
            <ul className="divide-y divide-stone-100">
              {records.map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-2 py-2">
                  <span className="flex flex-col">
                    <span>{r.label}</span>
                    <span className="text-sm text-stone-500">
                      {md(r.date)}
                      {r.note ? ` · ${r.note}` : ''}
                    </span>
                  </span>
                  <span className={r.amount < 0 ? 'text-stone-700' : 'text-emerald-800'}>
                    {r.amount > 0 ? '+' : ''}
                    {formatWon(r.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {sheet === 'adjust' &&
        (loan ? (
          <AdjustSheet
            title="실제 잔액 맞추기"
            hint="은행 앱에 보이는 대출 잔액(남은 원금)을 입력해 주세요. 앱의 남은 원금을 그 금액으로 바꾸고 차이를 기록해 둬요."
            current={loan.principal}
            onSave={(v) => setActualPrincipal(account.id, v, today)}
            onClose={() => setSheet(null)}
          />
        ) : (
          <AdjustSheet
            title={isInvest ? '평가액 업데이트' : '실제 잔액 맞추기'}
            hint={isInvest ? '증권 앱에 보이는 지금 평가액을 입력해 주세요.' : `은행 앱에 보이는 ${account.name} 잔액을 입력해 주세요. 이자가 붙었다면 여기서 반영돼요.`}
            current={account.balance}
            onSave={(v) => setActualBalance(account.id, v, today)}
            onClose={() => setSheet(null)}
          />
        ))}
      {sheet === 'emergency' && <EmergencyUseSheet from={account} onClose={() => setSheet(null)} />}
      {sheet === 'extra' && loan && <ExtraRepaySheet loan={loan} onClose={() => setSheet(null)} />}
    </>
  )
}
