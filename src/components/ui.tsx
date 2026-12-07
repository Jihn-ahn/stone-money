// 공통 입력·버튼. 글자 16px 이상, 터치 영역 44px 이상.

import { useEffect, useState, type ReactNode } from 'react'
import { toKoreanUnit, withCommas } from '../lib/money'

const inputClass =
  'min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20'

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      {children}
      {hint && <span className="text-sm text-stone-500">{hint}</span>}
    </label>
  )
}

const digitsOnly = (s: string) => s.replace(/[^\d]/g, '')

/** 금액 입력: 숫자 키패드, 천 단위 콤마, 아래에 "120만 원" 표기 */
export function MoneyInput({
  value,
  onChange,
  placeholder = '0',
}: {
  value: number | null
  onChange: (v: number | null) => void
  placeholder?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <input
          className={`${inputClass} pr-9 text-right`}
          inputMode="numeric"
          placeholder={placeholder}
          value={value === null ? '' : withCommas(value)}
          onChange={(e) => {
            const d = digitsOnly(e.target.value).slice(0, 13)
            onChange(d === '' ? null : Number(d))
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-stone-500">원</span>
      </div>
      {value !== null && value > 0 && <span className="text-right text-sm text-stone-500">{toKoreanUnit(value)}</span>}
    </div>
  )
}

/** 정수 입력 (개월 수 등) */
export function IntInput({
  value,
  onChange,
  suffix,
  placeholder,
}: {
  value: number | null
  onChange: (v: number | null) => void
  suffix?: string
  placeholder?: string
}) {
  return (
    <div className="relative">
      <input
        className={`${inputClass} ${suffix ? 'pr-12' : ''} text-right`}
        inputMode="numeric"
        placeholder={placeholder}
        value={value ?? ''}
        onChange={(e) => {
          const d = digitsOnly(e.target.value).slice(0, 4)
          onChange(d === '' ? null : Number(d))
        }}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-stone-500">{suffix}</span>}
    </div>
  )
}

/** 연이율(%) 입력: 소수점 허용 */
export function RateInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  return (
    <div className="relative">
      <input
        className={`${inputClass} pr-9 text-right`}
        inputMode="decimal"
        placeholder="0"
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6)
          setText(t)
          onChange(t === '' || t === '.' ? null : Number(t))
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-stone-500">%</span>
    </div>
  )
}

export function TextInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return <input className={inputClass} value={value} placeholder={placeholder} maxLength={30} onChange={(e) => onChange(e.target.value)} />
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
}: {
  value: T | null
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  placeholder?: string
  /** Field 밖에서 쓸 때 화면 낭독기용 이름 */
  ariaLabel?: string
}) {
  return (
    <select
      className={inputClass}
      aria-label={ariaLabel}
      value={value === null ? '' : String(value)}
      onChange={(e) => {
        const found = options.find((o) => String(o.value) === e.target.value)
        if (found) onChange(found.value)
      }}
    >
      {value === null && <option value="">{placeholder ?? '선택'}</option>}
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input type="date" className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="text-base">{label}</span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-stone-300 transition peer-checked:bg-emerald-600 after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  className = '',
  pressed,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  disabled?: boolean
  className?: string
  /** 둘 중 하나를 고르는 버튼이면 선택됐는지 (화면 낭독기에 알림) */
  pressed?: boolean
}) {
  const styles = {
    primary: 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-stone-300 disabled:text-stone-500',
    secondary: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 disabled:opacity-40',
    ghost: 'text-emerald-800 hover:bg-emerald-50 disabled:opacity-30',
    danger: 'text-red-700 hover:bg-red-50 disabled:opacity-40',
  }[variant]
  return (
    <button type="button" className={`min-h-11 rounded-xl px-4 text-base font-medium transition ${styles} ${className}`} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white p-4 shadow-sm ${className}`}>{children}</div>
}

/** 아래에서 올라오는 창 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="mx-auto flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-2xl bg-stone-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <Button variant="ghost" onClick={onClose}>
            닫기
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** 비난하지 않는 안내 문구 목록 */
export function Notice({ items, tone = 'warn' }: { items: string[]; tone?: 'warn' | 'info' }) {
  if (items.length === 0) return null
  const color = tone === 'warn' ? 'bg-amber-50 text-amber-900 border-amber-200' : 'bg-sky-50 text-sky-900 border-sky-200'
  return (
    <ul className={`flex flex-col gap-1 rounded-xl border p-3 text-sm ${color}`}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  )
}
