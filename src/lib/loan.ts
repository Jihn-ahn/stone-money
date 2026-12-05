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
