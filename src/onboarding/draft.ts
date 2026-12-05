// 온보딩 입력값(임시 저장본)과 단계별 검사.
// 완료 전까지는 settings.onboardingDraft에만 저장하고, 완료할 때 실제 표들로 옮긴다.

import { cycleMonth, annualAccrual, fixedTotal } from '../lib/fixedExpense'
import { amortizedPayment } from '../lib/loan'
import { formatWon } from '../lib/money'
import { cycleContaining } from '../lib/payCycle'
import type { DateStr } from '../lib/date'
import { presetAmounts, validateAllocation, type AccountSubtype, type PresetId, type PresetRole } from '../lib/allocation'

export type SavingKind = 'installment' | 'deposit' | 'invest' | 'emergency' | 'debt'
/** 온보딩에서 만드는 통장 종류 (자유 통장은 프리셋·분배 단계에서 생긴다) */
export type DraftKind = SavingKind | 'free'

export interface DraftAccount {
  id: string
  subtype: DraftKind
  /** 프리셋이 자동으로 만든 통장 (프리셋을 바꾸면 다시 만든다) */
  auto?: boolean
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
  /** 분배 금액: 'living', 'fixed', 또는 통장 id → 금액 */
  allocation: Record<string, number | null>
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
  allocation: {},
})

export const SAVING_LABELS: Record<DraftKind, string> = {
  installment: '적금',
  deposit: '예금',
  invest: '투자',
  emergency: '비상금',
  debt: '대출',
  free: '자유',
}

export function newDraftAccount(subtype: DraftKind, auto = false): DraftAccount {
  return {
    id: crypto.randomUUID(),
    subtype,
    auto,
    name: subtype === 'debt' ? '' : `${SAVING_LABELS[subtype]} 통장`,
    productName: '',
    rate: subtype === 'emergency' || subtype === 'free' || auto ? 0 : null,
    balance: auto || subtype === 'free' ? 0 : null,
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

// ── 프리셋과 분배 ────────────────────────────────────────

export interface AllocationRow {
  key: string // 'living' | 'fixed' | 통장 id
  subtype: AccountSubtype
  name: string
}

/** 월 분배 목록에 나오는 통장 (예금은 목돈 통장이라 제외) */
export function allocationRows(d: OnboardingDraft): AllocationRow[] {
  return [
    { key: 'living', subtype: 'living', name: '생활비 통장' },
    { key: 'fixed', subtype: 'fixed', name: '고정비 통장' },
    ...d.accounts.filter((a) => a.subtype !== 'deposit').map((a) => ({ key: a.id, subtype: a.subtype, name: a.name || SAVING_LABELS[a.subtype] })),
  ]
}

export function draftLoanMinimums(d: OnboardingDraft): Record<string, number> {
  const result: Record<string, number> = {}
  for (const a of d.accounts) if (a.subtype === 'debt') result[a.id] = loanMonthlyPayment(a) ?? 0
  return result
}

const PRESET_ROLES: Exclude<PresetRole, 'living'>[] = ['installment', 'invest', 'emergency', 'free']

/**
 * 프리셋 고르기: 필요한 통장이 없으면 자동으로 만들고(이전 프리셋이 만든 통장은 정리), 분배 금액을 채운다.
 * 이미 등록한 같은 종류 통장이 있으면 첫 번째 통장을 쓴다.
 */
export function applyPreset(d: OnboardingDraft, id: PresetId, today: DateStr): OnboardingDraft {
  const fixed = draftFixedTotal(d, today)
  const loanMins = draftLoanMinimums(d)
  const loanTotal = Object.values(loanMins).reduce((s, v) => s + v, 0)
  const result = presetAmounts(id, { netPay: d.netPay ?? 0, fixedTotal: fixed, loanMinimumTotal: loanTotal })

  const accounts = d.accounts.filter((a) => !a.auto)
  const allocation: Record<string, number | null> = { living: 0, fixed }
  for (const a of accounts) allocation[a.id] = a.subtype === 'debt' ? loanMins[a.id] : 0
  if (!result.ok) return { ...d, preset: id, accounts, allocation }

  allocation.living = result.amounts.living
  for (const role of PRESET_ROLES) {
    const amount = result.amounts[role]
    let target = accounts.find((a) => a.subtype === role)
    if (!target && amount > 0) {
      target = newDraftAccount(role, true)
      accounts.push(target)
    }
    if (target) allocation[target.id] = amount
  }
  return { ...d, preset: id, accounts, allocation }
}

export function checkStep4(d: OnboardingDraft, today: DateStr): string[] {
  if (!d.preset) return ['시작할 프리셋을 하나 골라 주세요.']
  const loanTotal = Object.values(draftLoanMinimums(d)).reduce((s, v) => s + v, 0)
  const r = presetAmounts(d.preset, { netPay: d.netPay ?? 0, fixedTotal: draftFixedTotal(d, today), loanMinimumTotal: loanTotal })
  if (!r.ok) return [`고정비와 대출 상환액을 합하면 월급보다 ${formatWon(r.shortBy)} 많아요. 이전 단계에서 금액을 확인해 주세요.`]
  return []
}

export function draftAllocationResult(d: OnboardingDraft, today: DateStr) {
  return validateAllocation({
    netPay: d.netPay ?? 0,
    items: allocationRows(d).map((r) => ({ accountId: r.key, subtype: r.subtype, amount: d.allocation[r.key] ?? 0 })),
    fixedTotal: draftFixedTotal(d, today),
    loanMinimums: draftLoanMinimums(d),
    minLivingCost: 0, // 온보딩에서 정한 생활비가 최소 생활비의 기본값이 된다
  })
}

export function checkStep5(d: OnboardingDraft, today: DateStr): string[] {
  const r = draftAllocationResult(d, today)
  const issues: string[] = []
  if (r.remaining > 0) issues.push(`아직 ${formatWon(r.remaining)}이 남았어요. 남은 돈도 통장에 나눠 주세요.`)
  if (r.remaining < 0) issues.push(`${formatWon(-r.remaining)}을 초과했어요. 금액을 조금 줄여 주세요.`)
  const names = Object.fromEntries(allocationRows(d).map((row) => [row.key, row.name]))
  for (const e of r.errors) {
    if (e.type === 'fixedTooLow') issues.push(`고정비 통장에는 고정비 합계만큼은 넣어야 해요. (${formatWon(e.shortBy)} 부족)`)
    if (e.type === 'loanTooLow') issues.push(`${names[e.accountId]}: 월 상환액보다 ${formatWon(e.shortBy)} 적어요.`)
  }
  return issues
}
