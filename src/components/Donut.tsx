// 도넛 차트 + 범례 (비율은 미리 계산해서 넘긴다). 가운데 글자(선택), 화면 낭독기용 요약 포함

import { formatWon } from '../lib/money'

const COLORS = ['#047857', '#0ea5e9', '#f59e0b', '#e11d48', '#8b5cf6', '#14b8a6', '#78716c', '#84cc16', '#f97316', '#64748b']

export interface DonutItem {
  key: string
  label: string
  value: number
  /** 0~1 */
  ratio: number
}

export function Donut({ items, center, title }: { items: DonutItem[]; center?: { value: string; label: string }; title: string }) {
  const r = 15.9155 // 둘레 100
  const gap = items.filter((t) => t.ratio > 0).length > 1 ? 0.6 : 0 // 조각 사이 틈
  let offset = 0
  const summary = `${title}: ${items.map((t) => `${t.label} ${Math.round(t.ratio * 100)}%`).join(', ')}`
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" role="img" aria-label={summary}>
          <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-stone-200)" strokeWidth="4.5" />
          {items.map((t, i) => {
            const len = Math.max(0, t.ratio * 100 - gap)
            const el = (
              <circle
                key={t.key}
                cx="18"
                cy="18"
                r={r}
                fill="none"
                stroke={COLORS[i % COLORS.length]}
                strokeWidth="4.5"
                strokeDasharray={`${len} ${100 - len}`}
                strokeDashoffset={-offset}
              />
            )
            offset += t.ratio * 100
            return el
          })}
        </svg>
        {center && (
          <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
            <span className="text-xs text-stone-500">{center.label}</span>
            <span className="text-xl font-bold">{center.value}</span>
          </div>
        )}
      </div>
      <ul className="flex w-full flex-col gap-1 text-sm">
        {items.map((t, i) => (
          <li key={t.key} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{t.label}</span>
            <span className="text-stone-500">{Math.round(t.ratio * 100)}%</span>
            <span className="w-24 text-right font-medium">{formatWon(t.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
