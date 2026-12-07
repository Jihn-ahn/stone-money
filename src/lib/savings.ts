// 저축형 통장 예상치: 만기 예상 수령액(세전), 1년 뒤 예상액, 대출 진행 상황

import { addMonths, makeDate, daysInMonth, parseDate, type DateStr } from './date'
import { payoffPlan } from './loan'

/** today부터 target까지 꽉 채운 개월 수 (지났으면 0) */
export function monthsUntil(today: DateStr, target: DateStr): number {
  const a = parseDate(today)
  const b = parseDate(target)
  const months = (b.year - a.year) * 12 + (b.month - a.month) - (b.day < a.day ? 1 : 0)
  return Math.max(0, months)
}

/** today에서 n개월 뒤 날짜 (없는 날짜면 그달 말일) */
export function monthsLater(today: DateStr, n: number): DateStr {
  const t = parseDate(today)
  const { year, month } = addMonths(t.year, t.month, n)
  return makeDate(year, month, Math.min(t.day, daysInMonth(year, month)))
}

const monthlyRate = (ratePct: number) => ratePct / 100 / 12

/**
 * 적금(단리, 매월 초 납입): 지금 잔액 C는 남은 n개월 동안, 매달 넣는 P는 넣은 달부터 만기까지 이자가 붙는다.
 * = C + P×n + C×r×n + P×r×n(n+1)/2 (원 단위 반올림, 세전)
 */
export function installmentMaturity(balance: number, monthly: number, ratePct: number, months: number): number {
  const r = monthlyRate(ratePct)
  return balance + monthly * months + Math.round(balance * r * months + (monthly * r * months * (months + 1)) / 2)
}

/** 예금(단리): 지금 금액에 남은 개월 수만큼 이자 (세전) */
export function depositMaturity(balance: number, ratePct: number, months: number): number {
  return balance + Math.round(balance * monthlyRate(ratePct) * months)
}

/** 투자·비상금(월복리 근사): n개월 뒤 예상액 = C(1+r)^n + P((1+r)^n − 1)/r */
export function compoundFuture(balance: number, monthly: number, ratePct: number, months: number): number {
  const r = monthlyRate(ratePct)
  if (r === 0) return balance + monthly * months
  const g = Math.pow(1 + r, months)
  return Math.round(balance * g + (monthly * (g - 1)) / r)
}

export interface SavingEstimate {
  label: string
  amount: number
}

/**
 * 통장 카드에 보여줄 예상치 (모두 세전).
 * 적금·예금에 만기일이 있으면 만기 예상 수령액, 없으면(또는 투자·비상금) 지금 배분액으로 1년 뒤 예상액.
 */
export function savingEstimate(
  account: { subtype: string; balance: number; rate: number; maturityDate?: DateStr },
  monthly: number,
  today: DateStr,
): SavingEstimate | null {
  const { subtype, balance, rate, maturityDate } = account
  if (subtype === 'installment' || subtype === 'deposit') {
    if (maturityDate) {
      if (maturityDate <= today) return { label: '만기일이 됐어요', amount: balance }
      const n = monthsUntil(today, maturityDate)
      const amount = subtype === 'installment' ? installmentMaturity(balance, monthly, rate, n) : depositMaturity(balance, rate, n)
      return { label: '만기 예상 수령액', amount }
    }
    if (subtype === 'deposit') return null
    return { label: '1년 뒤 예상', amount: installmentMaturity(balance, monthly, rate, 12) }
  }
  if (subtype === 'invest' || subtype === 'emergency') return { label: '1년 뒤 예상', amount: compoundFuture(balance, monthly, rate, 12) }
  return null
}

/** 대출 진행 상황: 갚은 비율, 예상 완납 시점(달), 앞으로 낼 이자 */
export function loanProgress(
  loan: { startPrincipal: number; principal: number; rate: number; monthlyPayment: number },
  today: DateStr,
): { progress: number; payoffMonths: number | null; payoffDate: DateStr | null; futureInterest: number | null } {
  const paid = loan.startPrincipal - loan.principal
  const progress = loan.startPrincipal > 0 ? Math.max(0, Math.min(100, Math.round((paid * 100) / loan.startPrincipal))) : 100
  if (loan.principal <= 0) return { progress: 100, payoffMonths: 0, payoffDate: today, futureInterest: 0 }
  const plan = payoffPlan(loan.principal, loan.rate, loan.monthlyPayment)
  if (!plan) return { progress, payoffMonths: null, payoffDate: null, futureInterest: null }
  return { progress, payoffMonths: plan.months, payoffDate: monthsLater(today, plan.months), futureInterest: plan.totalInterest }
}

/**
 * 만기 후 옮기기의 수령액 기본값(세전 추정). 시작일을 모르므로
 * 적금은 "매달 monthly씩 balance÷monthly 개월 넣었다"고 보고 넣은 달부터 단리 이자를 더한다.
 * 그 밖(예금, 매달 넣는 금액 0)은 지금 잔액 그대로 — 사용자가 실제 받은 금액으로 고친다.
 */
export function maturedEstimate(subtype: string, balance: number, monthly: number, ratePct: number): number {
  if (subtype !== 'installment' || monthly <= 0 || balance <= 0) return balance
  const n = Math.round(balance / monthly)
  return balance + Math.round((monthly * monthlyRate(ratePct) * n * (n + 1)) / 2)
}
