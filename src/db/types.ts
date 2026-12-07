// 저장하는 데이터의 모양. docs/DATA_MODEL.md와 같게 유지한다.

import type { AccountSubtype } from '../lib/allocation'
import type { DateStr } from '../lib/date'
import type { TransferKind } from '../lib/ledger'
import type { OnboardingDraft } from '../onboarding/draft'

export interface SalaryHistoryEntry {
  effectiveFrom: DateStr
  netPay: number
  payday: number
  weekendAdjust: boolean
}

export interface SalaryProfile {
  id: 'me'
  history: SalaryHistoryEntry[]
  minLivingCost: number
}

export interface PayCycle {
  id: DateStr // 주기 시작일
  endDate: DateStr
  salary: number
  closed: boolean
  /** 앱을 처음 시작한 주기 ([이번 달은 이미 나눴어요]를 보여준다) */
  isFirst?: boolean
  closingAction?: { type: 'carryOver' | 'moveToSaving'; toAccountId?: string }
  /** 고정비 합계가 바뀌어 고정비 분배액을 조정한 금액(+면 생활비에서 가져옴). 배너 안내용 */
  fixedAdjust?: number
}

export interface Account {
  id: string
  name: string
  order: number
  color?: string
  icon?: string
  kind: 'cash' | 'saving'
  subtype: AccountSubtype
  productName?: string
  rate: number
  interestType: 'simple' | 'monthlyCompound' | 'none'
  openingBalance: number
  balance: number
  maturityDate?: DateStr
  status: 'active' | 'matured'
  deletable: boolean
}

export interface Loan {
  accountId: string
  startPrincipal: number
  principal: number
  rate: number
  method: 'amortized' | 'fixedAmount'
  monthlyPayment: number
  remainingMonths?: number
  totalInterestPaid: number
  totalPrincipalPaid: number
}

export interface AllocationRule {
  id: string
  effectiveFrom: DateStr
  items: { accountId: string; amount: number }[]
}

export interface Distribution {
  id: string
  cycleId: DateStr
  accountId: string
  amount: number
  checked: boolean
  checkedAt?: string
  /** [이번 달은 이미 나눴어요]로 완료 처리: 잔액에 반영하지 않았다 */
  preApplied?: boolean
  interestPart?: number
  principalPart?: number
}

export interface FixedExpense {
  id: string
  name: string
  order: number
  active: boolean
  kind: 'monthly' | 'annual' | 'lumpSum'
  amount: number
  dueDay?: number
  dueMonth?: number
  lastPaidCycleId?: DateStr
}

export interface FixedPayment {
  id: string
  cycleId: DateStr
  fixedExpenseId: string
  plannedAmount: number
  paid: boolean
  paidAmount: number
  paidDate?: DateStr
}

export interface Transaction {
  id: string
  accountId: string
  categoryId: string
  amount: number
  date: DateStr
  memo?: string
  payMethod?: 'cash' | 'credit'
}

export interface Transfer {
  id: string
  kind: TransferKind
  fromAccountId: string | null
  toAccountId: string | null
  amount: number
  date: DateStr
  memo?: string
  groupId?: string
  option?: 'shortenTerm' | 'lowerPayment'
}

export interface ExtraIncome {
  id: string
  date: DateStr
  amount: number
  memo?: string
  splits: { accountId: string; amount: number }[]
}

export interface Goal {
  id: string
  name: string
  priority: number
  type: 'saving' | 'emergency' | 'debt'
  targetAmount: number
  termMonths?: number
  targetDate?: DateStr
  rateOverride?: number
  accountId: string
}

export interface Category {
  id: string
  name: string
  icon?: string
  order: number
  isFallback: boolean
}

export interface Settings {
  id: 'app'
  onboardingStep: number | 'done'
  /** 온보딩 중 입력값 임시 저장 (완료하면 실제 표들로 옮기고 지운다) */
  onboardingDraft?: OnboardingDraft
  closingDefault?: 'carryOver' | { type: 'moveToSaving'; toAccountId: string }
  lastBackupAt?: string
  dismissedBanners: string[]
  persistGranted?: boolean
  // PIN 잠금 [3차]
  pinHash?: string
  pinSalt?: string
  pinIterations?: number
  pinFailCount?: number
  pinLockedUntil?: string
  /** 자리 수를 채우면 바로 확인하려고 저장 */
  pinLength?: number
  autoLockMinutes?: number
}
