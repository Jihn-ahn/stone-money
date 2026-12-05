// 도넛 차트 + 범례 (비율은 미리 계산해서 넘긴다)

import { formatWon } from '../lib/money'

const COLORS = ['#047857', '#0ea5e9', '#f59e0b', '#e11d48', '#8b5cf6', '#14b8a6', '#78716c', '#84cc16', '#f97316', '#64748b']

export interface DonutItem {
  key: string
  label: string
  value: number
  /** 0~1 */
  ratio: number
}

export function Donut({ items }: { items: DonutItem[] }) {
  const r = 15.9155 // 둘레 100
  let offset = 0
  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 36 36" className="h-28 w-28 shrink-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="#e7e5e4" strokeWidth="5" />
        {items.map((t, i) => {
          const len = t.ratio * 100
          const el = (
            <circle
              key={t.key}
              cx="18"
              cy="18"
              r={r}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth="5"
              strokeDasharray={`${len} ${100 - len}`}
              strokeDashoffset={-offset}
            />
          )
          offset += len
          return el
        })}
      </svg>
      <ul className="flex w-full flex-col gap-1 text-sm">
        {items.map((t, i) => (
          <li key={t.key} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate">{t.label}</span>
            <span className="text-stone-500">{Math.round(t.ratio * 100)}%</span>
            <span className="w-20 text-right font-medium">{formatWon(t.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
