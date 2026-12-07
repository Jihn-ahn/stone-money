// [차액만 처리]: 늘어난 돈을 어디에 넣을지 / 줄어든 돈을 어디서 뺄지 통장별로 입력 (월급날·수입 변경에서 같이 씀)

import { Card, MoneyInput, Notice } from '../components/ui'
import { reducibleAmount, type CycleItem } from '../lib/salaryChange'
import { formatWon } from '../lib/money'

export function DiffAdjustCard({
  items,
  diff,
  adjust,
  onChange,
  loanMinimums,
  issues,
}: {
  items: CycleItem[]
  diff: number
  adjust: Record<string, number>
  onChange: (accountId: string, v: number) => void
  loanMinimums: Record<string, number>
  issues: string[]
}) {
  return (
    <Card className="flex flex-col gap-3">
      <p className="font-semibold">{diff > 0 ? `늘어난 ${formatWon(diff)}을 어디에 넣을까요?` : `줄어든 ${formatWon(-diff)}을 어디서 뺄까요?`}</p>
      {items.map((i) => {
        const max = diff < 0 ? reducibleAmount(i, loanMinimums) : null
        const after = i.amount + (diff > 0 ? 1 : -1) * (adjust[i.accountId] ?? 0)
        return (
          <div key={i.accountId} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{i.name}</span>
              <span className="text-stone-500">
                {formatWon(i.amount)} → {formatWon(after)}
              </span>
            </div>
            {max === 0 ? (
              <p className="text-sm text-stone-400">{i.subtype === 'fixed' ? '고정비 통장은 줄일 수 없어요.' : '더 줄일 수 없어요.'}</p>
            ) : (
              <MoneyInput value={adjust[i.accountId] ?? null} onChange={(v) => onChange(i.accountId, v ?? 0)} />
            )}
          </div>
        )
      })}
      <Notice items={issues} />
    </Card>
  )
}
