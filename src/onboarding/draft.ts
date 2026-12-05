// 온보딩 입력값(임시 저장본)과 단계별 검사.
// 완료 전까지는 settings.onboardingDraft에만 저장하고, 완료할 때 실제 표들로 옮긴다.

import { cycleMonth, annualAccrual, fixedTotal } from '../lib/fixedExpense'
import { amortizedPayment } from '../lib/loan'
import { formatWon } from '../lib/money'
import { cycleContaining } from '../lib/payCycle'
import type { DateStr } from '../lib/date'
import type { PresetId } from '../lib/allocation'

export type SavingKind = 'installment' | 'deposit' | 'invest' | 'emergency' | 'debt'

export interface DraftAccount {
  id: string
  subtype: SavingKind
  name: string
  productName: string
  rate: number | null
  /** 현재 잔액 (대출은 현재 대출 잔액) */
  balance: number | null
  maturityDate: DateStr | ''
  loanMethod: 'amortized' | 'fixedAmount'
  loanMonths: number | null
  loanMonthlyPayment: number | null
}

export interface DraftMonthlyFixed {
  id: string
  name: string
  amount: number | null
  dueDay: number | null
}

export interface DraftAnnualFixed {
  id: string
  name: string
  amount: number | null
  dueMonth: number | null
}

export interface OnboardingDraft {
  netPay: number | null
  payday: number | null
  weekendAdjust: boolean
  livingBalance: number | null
  accounts: DraftAccount[]
  fixedMode: 'detail' | 'lumpSum'
  monthlyFixed: DraftMonthlyFixed[]
  annualEnabled: boolean
  annualFixed: DraftAnnualFixed[]
  lumpSum: number | null
  preset?: PresetId
}

export const emptyDraft = (): OnboardingDraft => ({
  netPay: null,
  payday: null,
  weekendAdjust: true,
  livingBalance: null,
  accounts: [],
  fixedMode: 'detail',
  monthlyFixed: [],
  annualEnabled: false,
  annualFixed: [],
  lumpSum: null,
  preset: undefined,
})

export const SAVING_LABELS: Record<SavingKind, string> = {
  installment: '적금',
  deposit: '예금',
  invest: '투자',
  emergency: '비상금',
  debt: '대출',
}

export function newDraftAccount(subtype: SavingKind): DraftAccount {
  return {
    id: crypto.randomUUID(),
    subtype,
    name: subtype === 'debt' ? '' : `${SAVING_LABELS[subtype]} 통장`,
    productName: '',
    rate: null,
    balance: null,
    maturityDate: '',
    loanMethod: 'amortized',
    loanMonths: null,
    loanMonthlyPayment: null,
  }
}

// ── 단계별 검사: 문제가 있으면 안내 문구 목록을 돌려준다 ─────────

export function checkStep1(d: OnboardingDraft): string[] {
  const issues: string[] = []
  if (!d.netPay || d.netPay <= 0) issues.push('월 실수령액을 입력해 주세요.')
  if (!d.payday || d.payday < 1 || d.payday > 31) issues.push('월급일을 1~31 사이로 골라 주세요.')
  return issues
}

/** 대출 월 상환액 (원리금균등이면 계산값, 직접 입력이면 입력값) */
export function loanMonthlyPayment(a: DraftAccount): number | null {
  if (a.loanMethod === 'fixedAmount') return a.loanMonthlyPayment
  if (a.balance === null || a.rate === null || !a.loanMonths) return null
  return amortizedPayment(a.balance, a.rate, a.loanMonths)
}

export function checkAccount(a: DraftAccount): string[] {
  const issues: string[] = []
  const label = a.name.trim() || SAVING_LABELS[a.subtype]
  if (!a.name.trim()) issues.push(`${SAVING_LABELS[a.subtype]} 이름을 입력해 주세요.`)
  if (a.balance === null) issues.push(`${label}: 현재 금액을 입력해 주세요.`)
  if (a.subtype === 'deposit' && !a.maturityDate) issues.push(`${label}: 만기일을 골라 주세요.`)
  if (a.subtype === 'debt') {
    if (a.rate === null) issues.push(`${label}: 연이율을 입력해 주세요. (없으면 0)`)
    if (a.loanMethod === 'amortized' && !a.loanMonths) issues.push(`${label}: 남은 상환 개월 수를 입력해 주세요.`)
    if (a.loanMethod === 'fixedAmount' && !a.loanMonthlyPayment) issues.push(`${label}: 월 상환액을 입력해 주세요.`)
  }
  return issues
}

export function checkStep2(d: OnboardingDraft): string[] {
  return d.accounts.flatMap(checkAccount)
}

/** 연간 지출 항목별 이번 주기 적립액 (온보딩 시점에는 이미 모은 돈 0으로 본다) */
export function draftAnnualAccruals(d: OnboardingDraft, today: DateStr): number[] {
  if (d.fixedMode !== 'detail' || !d.annualEnabled || !d.payday) return []
  const month = cycleMonth(cycleContaining(today, { payday: d.payday, weekendAdjust: d.weekendAdjust }))
  return d.annualFixed.map((a) =>
    a.amount && a.dueMonth ? annualAccrual({ annualAmount: a.amount, accrued: 0, currentMonth: month, dueMonth: a.dueMonth }) : 0,
  )
}

export function draftFixedTotal(d: OnboardingDraft, today: DateStr): number {
  if (d.fixedMode === 'lumpSum') return d.lumpSum ?? 0
  return fixedTotal(
    d.monthlyFixed.map((m) => m.amount ?? 0),
    draftAnnualAccruals(d, today),
  )
}

export function checkStep3(d: OnboardingDraft, today: DateStr): string[] {
  const issues: string[] = []
  if (d.fixedMode === 'lumpSum') {
    if (d.lumpSum === null) issues.push('고정비 합계를 입력해 주세요. (없으면 0)')
  } else {
    for (const m of d.monthlyFixed) {
      if (!m.name.trim() || !m.amount || !m.dueDay) issues.push(`매달 고정비 '${m.name || '이름 없음'}'의 이름·금액·납부일을 채워 주세요.`)
    }
    if (d.annualEnabled) {
      for (const a of d.annualFixed) {
        if (!a.name.trim() || !a.amount || !a.dueMonth) issues.push(`연간 지출 '${a.name || '이름 없음'}'의 이름·금액·납부월을 채워 주세요.`)
      }
    }
  }
  const total = draftFixedTotal(d, today)
  if (d.netPay && total > d.netPay) {
    issues.push(`고정비 합계가 월 실수령액보다 ${formatWon(total - d.netPay)} 많아요. 금액을 다시 확인해 주세요.`)
  }
  return issues
}
