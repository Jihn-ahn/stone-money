// 분배 설정 화면의 본체. 온보딩 Step 5, 설정, 월급날(이번 주기 전용)에서 같이 쓴다.

import type { AccountSubtype, AllocationResult } from '../lib/allocation'
import { formatWon, percentOf } from '../lib/money'
import { Button, MoneyInput, TextInput } from './ui'

export interface EditorRow {
  key: string
  subtype: AccountSubtype
  name: string
  /** 이름을 이 화면에서 바꿀 수 있으면 */
  onRename?: (name: string) => void
  /** 이 화면에서 지울 수 있으면 */
  onRemove?: () => void
}

const SUBTYPE_LABELS: Record<AccountSubtype, string> = {
  living: '생활비',
  fixed: '고정비',
  free: '자유',
  installment: '적금',
  deposit: '예금',
  invest: '투자',
  emergency: '비상금',
  debt: '대출 상환',
}

export function AllocationSummary({ netPay, result }: { netPay: number; result: AllocationResult }) {
  const r = result.remaining
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <dl className="flex flex-col gap-1 text-sm">
        <div className="flex justify-between">
          <dt>월 실수령액</dt>
          <dd>{formatWon(netPay)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>배정된 금액</dt>
          <dd>{formatWon(result.assigned)}</dd>
        </div>
      </dl>
      <p className={`mt-2 text-lg font-bold ${r === 0 ? 'text-emerald-700' : r > 0 ? 'text-amber-700' : 'text-red-700'}`}>
        {r === 0 ? '딱 맞게 나눴어요' : r > 0 ? `${formatWon(r)} 남았어요` : `${formatWon(-r)} 초과했어요`}
      </p>
    </div>
  )
}

export function AllocationEditor({
  netPay,
  rows,
  values,
  onChange,
  result,
  fixedTotal,
  loanMinimums,
  onFillRemainder,
}: {
  netPay: number
  rows: EditorRow[]
  values: Record<string, number | null>
  onChange: (key: string, value: number | null) => void
  result: AllocationResult
  fixedTotal: number
  loanMinimums: Record<string, number>
  onFillRemainder: () => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {rows.map((row) => {
        const amount = values[row.key] ?? 0
        const error = result.errors.find((e) => e.accountId === row.key)
        const warning = result.warnings.find((w) => w.accountId === row.key)
        return (
          <div key={row.key} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              {row.onRename ? (
                <div className="flex-1">
                  <TextInput value={row.name} onChange={row.onRename} />
                </div>
              ) : (
                <span className="font-semibold">{row.name}</span>
              )}
              <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-xs">{SUBTYPE_LABELS[row.subtype]}</span>
              {row.onRemove && (
                <Button variant="danger" onClick={row.onRemove}>
                  삭제
                </Button>
              )}
            </div>
            <MoneyInput value={values[row.key] ?? null} onChange={(v) => onChange(row.key, v)} />
            <input
              type="range"
              aria-label={`${row.name} 금액 조절`}
              className="h-11 w-full accent-emerald-700"
              min={0}
              max={netPay}
              step={10000}
              value={Math.min(amount, netPay)}
              onChange={(e) => onChange(row.key, Number(e.target.value))}
            />
            <div className="flex justify-between text-sm text-stone-500">
              <span>
                {row.subtype === 'fixed' && `고정비 합계 ${formatWon(fixedTotal)} 이상`}
                {row.subtype === 'debt' && loanMinimums[row.key] !== undefined && `월 상환액 ${formatWon(loanMinimums[row.key])} 이상`}
              </span>
              <span>({percentOf(amount, netPay)}%)</span>
            </div>
            {error?.type === 'fixedTooLow' && <p className="text-sm text-red-700">고정비 합계보다 {formatWon(error.shortBy)} 적어요.</p>}
            {error?.type === 'loanTooLow' && <p className="text-sm text-red-700">월 상환액보다 {formatWon(error.shortBy)} 적어요.</p>}
            {warning && <p className="text-sm text-amber-700">최소 생활비보다 {formatWon(warning.shortBy)} 적어요.</p>}
          </div>
        )
      })}
      {result.remaining > 0 && (
        <Button variant="secondary" onClick={onFillRemainder}>
          남은 돈 {formatWon(result.remaining)} 생활비에 넣기
        </Button>
      )}
    </div>
  )
}
