// 부채상환: 원리금균등 월 상환액, 상환 1회 반영, 예상 완납 시점

/** 원리금균등 월 상환액 (원 단위 올림). 이율 0이면 잔액 ÷ 개월 수 */
export function amortizedPayment(principal: number, annualRatePct: number, months: number): number {
  if (months <= 0) return principal
  const r = annualRatePct / 100 / 12
  if (r === 0) return Math.ceil(principal / months)
  return Math.ceil((principal * r) / (1 - Math.pow(1 + r, -months)))
}

/** 이번 달 이자 = 남은 원금 × 연이율 / 12 (원 단위 반올림) */
export function monthlyInterest(principal: number, annualRatePct: number): number {
  return Math.round((principal * annualRatePct) / 1200)
}

/**
 * '이체 완료' 체크 = 상환 1회.
 * 상환액이 이자보다 적으면 원금은 줄지 않는다. 남은 원금보다 많이 갚을 수는 없다.
 */
export function applyPayment(principal: number, annualRatePct: number, payment: number) {
  const interestDue = monthlyInterest(principal, annualRatePct)
  const interestPart = Math.min(payment, interestDue)
  const principalPart = Math.min(payment - interestPart, principal)
  return {
    interestPart,
    principalPart,
    paid: interestPart + principalPart,
    newPrincipal: principal - principalPart,
  }
}

/** 지금 상환액으로 계속 갚으면 몇 개월 뒤 끝나는지. 이자보다 적게 갚으면 끝나지 않음(null) */
export function payoffPlan(principal: number, annualRatePct: number, payment: number) {
  let left = principal
  let months = 0
  let totalInterest = 0
  while (left > 0) {
    const step = applyPayment(left, annualRatePct, payment)
    if (step.principalPart <= 0) return null
    left = step.newPrincipal
    totalInterest += step.interestPart
    months++
    if (months > 1200) return null // 100년 넘으면 계산 중단
  }
  return { months, totalInterest }
}

export interface ExtraRepaymentOption {
  /** 줄어드는 개월 수 (기간 단축) */
  monthsSaved: number
  /** 줄어드는 월 상환액 (월 상환액 감소) */
  paymentDrop: number
  newPayment: number
  newMonths: number
  /** 아끼는 이자 */
  interestSaved: number
}

/**
 * 일시 추가 상환: 남은 원금에서 extra를 뺀 뒤
 * [기간 단축] 월 상환액은 그대로 / [월 상환액 감소] 남은 개월 수는 그대로.
 * 지금 상환액으로 끝나지 않으면 null.
 */
export function extraRepaymentOptions(principal: number, annualRatePct: number, payment: number, extra: number) {
  const base = payoffPlan(principal, annualRatePct, payment)
  if (!base) return null
  const left = Math.max(0, principal - extra)
  const shorter = payoffPlan(left, annualRatePct, payment) ?? { months: 0, totalInterest: 0 }
  const newPayment = left > 0 ? amortizedPayment(left, annualRatePct, base.months) : 0
  const lower = left > 0 ? (payoffPlan(left, annualRatePct, newPayment) ?? { months: base.months, totalInterest: 0 }) : { months: 0, totalInterest: 0 }
  const shortenTerm: ExtraRepaymentOption = {
    monthsSaved: base.months - shorter.months,
    paymentDrop: 0,
    newPayment: payment,
    newMonths: shorter.months,
    interestSaved: base.totalInterest - shorter.totalInterest,
  }
  const lowerPayment: ExtraRepaymentOption = {
    monthsSaved: base.months - lower.months,
    paymentDrop: payment - newPayment,
    newPayment,
    newMonths: lower.months,
    interestSaved: base.totalInterest - lower.totalInterest,
  }
  return { shortenTerm, lowerPayment }
}

/** 매달 extraMonthly를 더 갚으면 몇 개월 빨리 끝나고 이자를 얼마 아끼는지 */
export function monthlyExtraEffect(principal: number, annualRatePct: number, payment: number, extraMonthly: number) {
  const base = payoffPlan(principal, annualRatePct, payment)
  const faster = payoffPlan(principal, annualRatePct, payment + extraMonthly)
  if (!faster) return null
  if (!base) return { monthsSaved: null, interestSaved: null, months: faster.months }
  return { monthsSaved: base.months - faster.months, interestSaved: base.totalInterest - faster.totalInterest, months: faster.months }
}
