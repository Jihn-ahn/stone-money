// 홈: 순자산, 저축률, 알림 배너

import type { AccountSubtype } from './allocation'
import { diffDays, type DateStr } from './date'
import { formatWon } from './money'
import type { PayStatus } from './fixedPayment'

/** 순자산 = 총자산(대출 제외 통장 잔액 합) − 대출 남은 원금 합 */
export function netWorth(accounts: { subtype: AccountSubtype; balance: number }[], loanPrincipals: number[]) {
  const assets = accounts.filter((a) => a.subtype !== 'debt').reduce((s, a) => s + a.balance, 0)
  const debt = loanPrincipals.reduce((s, p) => s + p, 0)
  return { assets, debt, net: assets - debt }
}

const SAVING_TYPES: AccountSubtype[] = ['installment', 'deposit', 'invest', 'emergency']

/**
 * 이번 주기 저축률 = (적금·예금·투자·비상금 배분액 + 대출 원금 상환분) ÷ 실수령액.
 * 결과는 0~1 비율. 대출은 원금 상환분만 센다(이자는 저축이 아니다).
 */
export function savingsRate(items: { subtype: AccountSubtype; amount: number; principalPart?: number }[], salary: number): number {
  if (salary <= 0) return 0
  const saved = items.reduce(
    (s, i) => s + (SAVING_TYPES.includes(i.subtype) ? i.amount : i.subtype === 'debt' ? (i.principalPart ?? 0) : 0),
    0,
  )
  return saved / salary
}

export interface Banner {
  key: string
  text: string
  to: string
  /** 낮을수록 위 (기획서 알림 순서) */
  priority: number
}

export interface BannerInput {
  today: DateStr
  current: { id: DateStr; uncheckedCount: number; fixedAdjust?: number } | null
  previousUnchecked: { cycleId: DateStr; count: number } | null
  fixedDue: { expenseId: string; name: string; dueDate: DateStr; status: PayStatus }[]
  closingCycleId: DateStr | null
  annualDue: { expenseId: string; name: string; amount: number; saved: number; paid: boolean }[]
  /** 사용 중인 적금·예금 중 만기일이 있는 것 */
  maturities: { accountId: string; name: string; maturityDate: DateStr }[]
  fixedAccountId: string | null
  /** 백업 기준일: 마지막 백업일, 없으면 앱을 처음 쓴 날 */
  backupBase: { date: DateStr; never: boolean } | null
  installed: boolean
  dismissed: string[]
}

/** 앱 안 배너: 우선순위 순으로 최대 3개, 닫은 배너는 뺀다 */
export function buildBanners(i: BannerInput): Banner[] {
  const list: Banner[] = []
  const fixedTo = i.fixedAccountId ? `/ledger?a=${i.fixedAccountId}` : '/ledger'

  if (i.current && i.current.id === i.today && i.current.uncheckedCount > 0) {
    list.push({ key: `payday:${i.current.id}`, priority: 1, to: '/payday', text: `오늘은 월급날이에요! 통장별로 이체해 주세요 (${i.current.uncheckedCount}개)` })
  }
  if (i.previousUnchecked && i.previousUnchecked.count > 0) {
    list.push({
      key: `unchecked:${i.previousUnchecked.cycleId}`,
      priority: 1,
      to: '/payday',
      text: `지난 주기에 체크하지 않은 이체가 ${i.previousUnchecked.count}개 있어요`,
    })
  }
  for (const f of [...i.fixedDue].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    const text =
      f.status === 'overdue'
        ? `${f.name} 납부일이 지났어요. 냈다면 체크해 주세요`
        : f.status === 'today'
          ? `오늘은 ${f.name} 납부일이에요`
          : f.status === 'soon'
            ? `${f.name} 납부일이 ${diffDays(f.dueDate, i.today)}일 남았어요`
            : null
    if (text) list.push({ key: `fixedDue:${f.expenseId}:${f.dueDate}:${f.status}`, priority: 2, to: fixedTo, text })
  }
  if (i.closingCycleId) {
    list.push({ key: `closing:${i.closingCycleId}`, priority: 3, to: '/ledger', text: '지난 주기가 끝났어요. 남은 생활비를 정리해 주세요' })
  }
  for (const m of i.maturities) {
    const left = diffDays(m.maturityDate, i.today)
    if (left > 7) continue
    list.push({
      key: `maturity:${m.accountId}:${left > 0 ? 'soon' : 'due'}`,
      priority: 4,
      to: left > 0 ? `/accounts/${m.accountId}` : `/accounts/${m.accountId}/mature`,
      text: left > 0 ? `${m.name} 만기가 ${left}일 남았어요` : `${m.name} 만기일이에요. 받은 돈을 옮겨 주세요`,
    })
  }
  for (const a of i.annualDue) {
    if (a.paid || !i.current) continue
    const short = a.amount - a.saved
    list.push({
      key: `annual:${a.expenseId}:${i.current.id}`,
      priority: 5,
      to: fixedTo,
      text: short > 0 ? `${a.name} 내는 달이에요. 적립이 ${formatWon(short)} 부족해요` : `${a.name} 내는 달이에요 (${formatWon(a.amount)})`,
    })
  }
  if (i.current?.fixedAdjust) {
    const d = i.current.fixedAdjust
    list.push({
      key: `fixedAdjust:${i.current.id}`,
      priority: 5,
      to: '/payday',
      text:
        d > 0
          ? `연간 지출 적립액이 늘어 생활비에서 ${formatWon(d)}을 고정비 통장으로 옮겼어요`
          : `연간 지출 적립액이 줄어 ${formatWon(-d)}을 생활비 통장으로 돌렸어요`,
    })
  }
  if (i.backupBase && diffDays(i.today, i.backupBase.date) >= 14) {
    list.push({
      key: `backup:${i.backupBase.never ? 'never' : i.backupBase.date}`,
      priority: 6,
      to: '/settings/backup',
      text: i.backupBase.never ? '아직 백업한 적이 없어요. 데이터를 파일로 저장해 두세요' : '마지막 백업 후 14일이 지났어요',
    })
  }
  if (!i.installed) {
    list.push({ key: 'install', priority: 7, to: '#install', text: '홈 화면에 추가하면 앱처럼 쓸 수 있어요' })
  }

  return list
    .filter((b) => !i.dismissed.includes(b.key))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 3)
}
