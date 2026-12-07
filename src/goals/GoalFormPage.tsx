// 목표 만들기·수정: 입력 즉시 월 필요 금액, 실수령액 대비 비율, 예상 달성 시점, 진행률. 저장한 목표는 [적용]으로 분배 반영

import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, Card, DateInput, Field, IntInput, MoneyInput, Notice, RateInput, Select, TextInput } from '../components/ui'
import type { Goal } from '../db/types'
import { todayKST, yearMonthLabel, type DateStr } from '../lib/date'
import { planGoals, type GoalView } from '../lib/goalPlan'
import { formatWon } from '../lib/money'
import { SAVING_LABELS } from '../onboarding/draft'
import { applyGoalAmount, deleteGoal, saveGoal } from './actions'
import { useGoalPlan, type GoalContext } from './useGoalPlan'

const SAVING_SUBTYPES = ['installment', 'deposit', 'invest', 'emergency']

export default function GoalFormPage() {
  const { goalId } = useParams()
  const today = todayKST()
  const ctx = useGoalPlan(today)
  if (ctx === undefined) return null
  if (ctx === null) return <p className="rounded-2xl bg-white p-4">월급 정보가 아직 없어요.</p>
  const editing = goalId ? ctx.input.goals.find((g) => g.id === goalId) : undefined
  if (goalId && !editing) return <p className="rounded-2xl bg-white p-4">목표를 찾을 수 없어요.</p>
  return <GoalForm key={goalId ?? 'new'} ctx={ctx} editing={editing} today={today} />
}

function GoalForm({ ctx, editing, today }: { ctx: GoalContext; editing?: Goal; today: DateStr }) {
  const navigate = useNavigate()
  const isDebt = editing?.type === 'debt'
  const [type, setType] = useState<'saving' | 'emergency'>(editing?.type === 'emergency' ? 'emergency' : 'saving')
  const [name, setName] = useState(editing?.name ?? '')
  const [target, setTarget] = useState<number | null>(editing?.targetAmount ?? null)
  const [byDate, setByDate] = useState(!!editing?.targetDate)
  const [termMonths, setTermMonths] = useState<number | null>(editing?.termMonths ?? null)
  const [targetDate, setTargetDate] = useState(editing?.targetDate ?? '')
  const [rate, setRate] = useState<number | null>(editing?.rateOverride ?? null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const choices = ctx.input.accounts.filter((a) => (type === 'emergency' ? a.subtype === 'emergency' : SAVING_SUBTYPES.includes(a.subtype)))
  const [accountId, setAccountId] = useState<string | null>(editing?.accountId ?? null)
  const account = isDebt ? ctx.input.accounts.find((a) => a.id === editing!.accountId) : (choices.find((a) => a.id === accountId) ?? choices[0])

  const draft: Goal = {
    id: editing?.id ?? '__draft__',
    priority: editing?.priority ?? (ctx.input.goals.at(-1)?.priority ?? 0) + 1,
    type: isDebt ? 'debt' : type,
    name: isDebt ? editing!.name : name.trim(),
    targetAmount: isDebt ? editing!.targetAmount : (target ?? 0),
    termMonths: byDate ? undefined : (termMonths ?? undefined),
    targetDate: byDate ? targetDate || undefined : undefined,
    rateOverride: isDebt ? undefined : (rate ?? undefined),
    accountId: account?.id ?? '',
  }
  const plan = planGoals({ ...ctx.input, goals: [...ctx.input.goals.filter((g) => g.id !== draft.id), draft] })
  const view = plan.views.find((v) => v.goal.id === draft.id)
  const issues = [
    !isDebt && !draft.name && '목표 이름을 적어 주세요.',
    !isDebt && !(draft.targetAmount > 0) && '목표 금액을 적어 주세요.',
    !account && '연결할 통장이 없어요.',
    !isDebt && view?.needsTerm && (byDate ? '목표일을 오늘 이후로 골라 주세요.' : '기간(개월)을 적어 주세요.'),
  ].filter((x): x is string => !!x)

  const save = () => {
    const { id: _id, priority: _priority, ...input } = draft
    void saveGoal(input, editing?.id).then(() => navigate('/goals'))
  }

  return (
    <>
      <Link to="/goals" className="text-emerald-800">
        ← 목표·통장
      </Link>
      <h1 className="text-2xl font-bold">{isDebt ? `${editing!.name} 갚기` : editing ? '목표 수정' : '새 목표'}</h1>

      {!isDebt && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant={type === 'saving' ? 'primary' : 'secondary'} pressed={type === 'saving'} onClick={() => setType('saving')}>
            저축 목표
          </Button>
          <Button
            variant={type === 'emergency' ? 'primary' : 'secondary'} pressed={type === 'emergency'}
            onClick={() => {
              setType('emergency')
              if (!name) setName('비상금')
            }}
          >
            비상금 목표
          </Button>
        </div>
      )}

      <Card className="flex flex-col gap-3">
        {isDebt ? (
          <p className="text-sm text-stone-600">대출 통장과 함께 생긴 목표예요. 언제까지 다 갚을지 정하면 매달 더 갚아야 할 금액을 알려 드려요.</p>
        ) : (
          <>
            <Field label="목표 이름">
              <TextInput value={name} onChange={setName} placeholder="예: 여행, 결혼, 전세자금" />
            </Field>
            <Field label="목표 금액" hint={type === 'emergency' ? '보통 생활비의 3~6개월분을 모아요.' : undefined}>
              <MoneyInput value={target} onChange={setTarget} />
            </Field>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant={!byDate ? 'primary' : 'secondary'} pressed={!byDate} onClick={() => setByDate(false)}>
            개월 수로
          </Button>
          <Button variant={byDate ? 'primary' : 'secondary'} pressed={byDate} onClick={() => setByDate(true)}>
            목표일로
          </Button>
        </div>
        {byDate ? (
          <Field label="목표일" hint="오늘이 속한 급여 주기부터 목표일이 속한 주기까지를 개월 수로 셈해요.">
            <DateInput value={targetDate} onChange={setTargetDate} />
          </Field>
        ) : (
          <Field label={isDebt ? '다 갚을 때까지 (선택)' : '기간'}>
            <IntInput value={termMonths} onChange={setTermMonths} suffix="개월" />
          </Field>
        )}
        {!isDebt &&
          (choices.length === 0 ? (
            <Notice items={[type === 'emergency' ? '비상금 통장이 없어요. 통장 관리에서 먼저 추가해 주세요.' : '연결할 저축형 통장(적금·예금·투자·비상금)이 없어요. 통장 관리에서 먼저 추가해 주세요.']} />
          ) : (
            <Field label="연결할 통장" hint="모은 금액은 이 통장 잔액에서 자동으로 계산해요.">
              <Select
                value={account?.id ?? null}
                onChange={setAccountId}
                options={choices.map((a) => ({ value: a.id, label: `${a.name} (${SAVING_LABELS[a.subtype as keyof typeof SAVING_LABELS]})` }))}
              />
            </Field>
          ))}
        {!isDebt && account && (
          <Field label="연이율 (선택)" hint={`비워 두면 통장 이율 ${account.rate}%로 계산해요.`}>
            <RateInput value={rate} onChange={setRate} />
          </Field>
        )}
      </Card>

      {view && !view.needsTerm && <CalcCard view={view} netPay={ctx.input.netPay} monthly={ctx.ruleAmounts[draft.accountId] ?? 0} isDebt={isDebt} />}

      <Notice items={issues} />
      <Button disabled={issues.length > 0} onClick={save}>
        {editing ? '저장하기' : '목표 만들기'}
      </Button>
      {editing && view && !view.needsTerm && issues.length === 0 && <ApplyCard ctx={ctx} view={view} today={today} onError={setError} />}
      {error && <Notice items={[error]} />}

      {editing &&
        !isDebt &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3">
            <p className="text-red-900">{editing.name} 목표를 지울까요? 통장과 잔액은 그대로 남아요.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                그대로 두기
              </Button>
              <Button variant="danger" className="border border-red-300 bg-white" onClick={() => void deleteGoal(editing.id).then(() => navigate('/goals'))}>
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            이 목표 지우기
          </Button>
        ))}
    </>
  )
}

function CalcCard({ view, netPay, monthly, isDebt }: { view: GoalView; netPay: number; monthly: number; isDebt: boolean }) {
  return (
    <Card className="flex flex-col gap-2">
      {view.isDeposit ? (
        <p>예금은 매달 넣지 않아요. 만기 예상 금액으로 판단해요.</p>
      ) : view.need === 0 ? (
        <p className="font-semibold text-emerald-800">{isDebt ? '지금 상환액으로 기간 안에 다 갚을 수 있어요' : '지금 모은 돈만으로 달성할 수 있어요'}</p>
      ) : (
        <div className="flex items-baseline justify-between">
          <span className="text-stone-600">{isDebt ? '매달 더 갚을 금액' : '월 필요 금액'}</span>
          <span className="text-xl font-bold">{formatWon(view.need)}</span>
        </div>
      )}
      {!view.isDeposit && view.need > 0 && <p className="text-sm text-stone-500">월 실수령액 {formatWon(netPay)}의 {view.needRatio}%</p>}
      <div className="h-2 overflow-hidden rounded-full bg-stone-100" aria-label={`진행률 ${view.progress}%`}>
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${view.progress}%` }} />
      </div>
      <p className="text-sm">
        {isDebt ? '갚은 원금' : '모은 금액'} {formatWon(view.current)} / {formatWon(view.target)} ({view.progress}%)
      </p>
      <p className="text-sm text-stone-600">
        예상 달성:{' '}
        {view.etaMonths === null
          ? isDebt
            ? '지금 상환액으로는 계산할 수 없어요'
            : `지금 배분액(월 ${formatWon(monthly)})으로는 닿지 않아요`
          : view.etaMonths === 0
            ? '이미 달성했어요'
            : `${yearMonthLabel(view.etaDate!)} (${view.etaMonths}개월 뒤${isDebt ? '' : `, 지금 배분액 월 ${formatWon(monthly)} 기준`})`}
      </p>
      {!isDebt && view.mode !== 'none' && <p className="text-sm text-stone-500">세금을 떼기 전 이자로 계산한 근사치예요.</p>}
    </Card>
  )
}

function ApplyCard({ ctx, view, today, onError }: { ctx: GoalContext; view: GoalView; today: DateStr; onError: (e: string | null) => void }) {
  const navigate = useNavigate()
  if (view.isDeposit || !ctx.livingId) return null
  const accountId = view.goal.accountId
  const loanMin = ctx.input.loans.find((l) => l.accountId === accountId)?.monthlyPayment ?? 0
  const before = ctx.ruleAmounts[accountId] ?? 0
  // 같은 통장에 다른 목표가 있으면 그 목표들의 월 필요액도 더한다
  const others = ctx.plan.views.filter((v) => v.goal.accountId === accountId && v.goal.id !== view.goal.id && !v.needsTerm).reduce((s, v) => s + v.need, 0)
  const after = (view.goal.type === 'debt' ? loanMin : 0) + view.need + others
  if (after === before) return <p className="text-sm text-stone-500">분배 설정의 {view.accountName} 금액이 이미 월 필요 금액과 같아요.</p>
  const livingBefore = ctx.ruleAmounts[ctx.livingId] ?? 0
  const livingAfter = livingBefore - (after - before)
  const belowMin = livingAfter < ctx.input.minLivingCost
  return (
    <Card className="flex flex-col gap-2">
      <p className="font-semibold">[적용]하면 다음 월급부터 이렇게 바뀌어요</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
        <dt>{view.accountName}</dt>
        <dd>
          {formatWon(before)} → <b>{formatWon(after)}</b>
        </dd>
        <dt>생활비 통장</dt>
        <dd>
          {formatWon(livingBefore)} → <b className={belowMin ? 'text-red-700' : ''}>{formatWon(livingAfter)}</b>
        </dd>
      </dl>
      {others > 0 && <p className="text-sm text-stone-500">같은 통장의 다른 목표 월 필요액 {formatWon(others)}도 함께 넣었어요.</p>}
      {belowMin && (
        <Notice items={[livingAfter < 0 ? '생활비 통장에서 뺄 돈이 모자라요.' : `생활비가 최소 생활비(${formatWon(ctx.input.minLivingCost)})보다 적어져요.`]} />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate('/settings/allocation')}>
          분배 설정에서 직접 조정
        </Button>
        <Button disabled={livingAfter < 0} onClick={() => void applyGoalAmount(accountId, after, today).then((p) => (p ? onError(p) : navigate('/goals')))}>
          적용하기
        </Button>
      </div>
    </Card>
  )
}
