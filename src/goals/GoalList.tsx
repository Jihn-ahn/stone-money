// 목표 목록: 우선순위 ▲▼, 진행률, 월 필요액, 달성 불가 경고와 해결안

import { Link } from 'react-router'
import { Button, Card } from '../components/ui'
import type { PlanResult } from '../lib/goalPlan'
import { formatWon } from '../lib/money'
import { moveGoal } from './actions'
import { yearMonthLabel } from '../lib/date'

const TYPE_LABEL = { saving: '저축', emergency: '비상금', debt: '대출 갚기' } as const

export function GoalWarning({ plan }: { plan: PlanResult }) {
  const p = plan.priority
  if (!p || p.shortfall <= 0) return null
  const needTotal = plan.views.filter((v) => !v.isDeposit).reduce((s, v) => s + v.need, 0)
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
      <p className="font-semibold">지금 계획으로는 달성이 어려워요</p>
      <p className="text-sm">
        저축 가능 금액 {formatWon(Math.max(0, p.savable))} / 목표 월 필요액 합 {formatWon(needTotal)}
        {plan.firstShortName && ` · 우선순위대로 채우면 '${plan.firstShortName}' 목표부터 모자라요.`}
      </p>
      {plan.fixes.length > 0 && (
        <ul className="list-disc pl-5 text-sm">
          {plan.fixes.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-amber-800">저축 가능 금액 = 실수령액 − 고정비 − 대출 최소 상환액 − 최소 생활비</p>
    </div>
  )
}

export default function GoalList({ plan }: { plan: PlanResult }) {
  const { views } = plan
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">목표</h2>
        <Link to="/goals/new" className="flex min-h-11 items-center rounded-xl px-3 font-medium text-emerald-800 hover:bg-emerald-50">
          + 목표
        </Link>
      </div>
      {views.length === 0 ? (
        <Card className="flex flex-col gap-2">
          <p>첫 목표를 만들어 볼까요?</p>
          <p className="text-sm text-stone-500">여행, 결혼, 비상금처럼 모을 금액과 기간을 정하면 매달 얼마씩 넣어야 하는지 알려 드려요.</p>
          <Link to="/goals/new" className="flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 font-medium text-white">
            목표 만들기
          </Link>
        </Card>
      ) : (
        <>
          <GoalWarning plan={plan} />
          <Card>
            <ul className="divide-y divide-stone-100">
              {views.map((v, i) => (
                <li key={v.goal.id} className="flex items-center gap-2 py-2">
                  <span className="w-6 text-center text-sm font-semibold text-stone-400">{i + 1}</span>
                  <Link to={`/goals/${v.goal.id}`} className="flex min-h-12 flex-1 flex-col gap-1">
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">{v.goal.name}</span>
                      <span className="text-sm text-stone-500">{TYPE_LABEL[v.goal.type]}</span>
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-stone-100" aria-label={`진행률 ${v.progress}%`}>
                      <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${v.progress}%` }} />
                    </span>
                    <span className="text-sm text-stone-500">
                      {v.progress}%
                      {v.needsTerm
                        ? ' · 기간을 다시 정해 주세요'
                        : v.need > 0
                          ? ` · 월 ${formatWon(v.need)}${v.goal.type === 'debt' ? ' 더' : ''}`
                          : v.etaMonths === 0
                            ? ' · 달성!'
                            : ''}
                      {v.etaDate && v.etaMonths ? ` · 예상 ${yearMonthLabel(v.etaDate)}` : ''}
                    </span>
                  </Link>
                  <span className="flex flex-col">
                    <Button variant="ghost" className="min-h-9 w-11 px-0" disabled={i === 0} onClick={() => void moveGoal(v.goal.id, -1)}>
                      <span aria-hidden>▲</span>
                      <span className="sr-only">{`${v.goal.name} 우선순위 올리기`}</span>
                    </Button>
                    <Button variant="ghost" className="min-h-9 w-11 px-0" disabled={i === views.length - 1} onClick={() => void moveGoal(v.goal.id, 1)}>
                      <span aria-hidden>▼</span>
                      <span className="sr-only">{`${v.goal.name} 우선순위 내리기`}</span>
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <p className="text-sm text-stone-500">▲▼로 우선순위를 바꿔요. 한 통장에 목표가 여러 개면 위에 있는 목표부터 채워요.</p>
        </>
      )}
    </section>
  )
}

/** 통장 카드 안 채우기 막대: 목표별 구간, 채운 부분은 진하게 */
export function FillBar({ plan, accountId }: { plan: PlanResult; accountId: string }) {
  const goals = plan.views.filter((v) => v.goal.type !== 'debt' && v.goal.accountId === accountId)
  if (goals.length === 0) return null
  const total = goals.reduce((s, v) => s + v.target, 0) || 1
  const currentIdx = goals.findIndex((v) => v.current < v.target)
  const current = goals[currentIdx]
  const next = currentIdx >= 0 ? goals[currentIdx + 1] : undefined
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {goals.map((v) => (
          <div key={v.goal.id} className="relative h-full bg-emerald-100" style={{ width: `${(v.target * 100) / total}%` }} title={v.goal.name}>
            <div className="h-full bg-emerald-600" style={{ width: `${v.target ? (v.current * 100) / v.target : 100}%` }} />
          </div>
        ))}
      </div>
      <span className="text-sm text-stone-600">
        {current ? `지금 채우는 중: ${current.goal.name} (${current.progress}%)` : '이 통장의 목표를 모두 채웠어요'}
        {next ? ` · 다음 차례: ${next.goal.name}` : ''}
      </span>
    </div>
  )
}
