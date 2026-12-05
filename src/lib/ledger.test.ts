import { describe, expect, it } from 'vitest'
import { computeBalance, computeLoanPrincipal, dailyBudget, isBalanceConsistent, spendShortfall, type BalanceSources } from './ledger'

const cycle = { start: '2026-11-25', end: '2026-12-24' }

describe('하루 사용 가능 금액', () => {
  it('잔액 ÷ 남은 일수(오늘 포함), 원 단위 내림', () => {
    expect(dailyBudget(500_000, '2026-12-05', cycle)).toBe(25_000) // 20일
    expect(dailyBudget(100_000, '2026-12-03', cycle)).toBe(4_545) // 22일
    expect(dailyBudget(30_000, '2026-12-24', cycle)).toBe(30_000) // 마지막 날
  })

  it('잔액이 없으면 0원', () => {
    expect(dailyBudget(0, '2026-12-05', cycle)).toBe(0)
  })
})

describe('잔액 부족', () => {
  it('지출이 잔액보다 크면 부족한 금액', () => {
    expect(spendShortfall(30_000, 42_000)).toBe(12_000)
    expect(spendShortfall(30_000, 30_000)).toBe(0)
  })
})

const empty: BalanceSources = { distributions: [], transactions: [], transfers: [], fixedPayments: [], extraIncomes: [] }

describe('기록으로 잔액 다시 계산', () => {
  it('생활비 통장: 시작 잔액 + 체크된 분배 − 지출 ± 이동', () => {
    const s: BalanceSources = {
      ...empty,
      distributions: [
        { accountId: 'living', amount: 1_000_000, checked: true },
        { accountId: 'living', amount: 1_000_000, checked: false }, // 체크 안 함(또는 취소)
        { accountId: 'living', amount: 1_000_000, checked: true, preApplied: true }, // '이미 나눴어요' → 반영 안 함
        { accountId: 'saving', amount: 500_000, checked: true },
      ],
      transactions: [
        { accountId: 'living', amount: 12_000 },
        { accountId: 'living', amount: 30_000 },
      ],
      transfers: [
        { kind: 'emergency', fromAccountId: 'emergency', toAccountId: 'living', amount: 50_000 },
        { kind: 'closing', fromAccountId: 'living', toAccountId: 'saving', amount: 100_000 },
      ],
      extraIncomes: [{ splits: [{ accountId: 'living', amount: 70_000 }, { accountId: 'saving', amount: 30_000 }] }],
    }
    const living = computeBalance({ id: 'living', subtype: 'living', openingBalance: 200_000 }, s)
    expect(living).toBe(200_000 + 1_000_000 - 42_000 + 50_000 - 100_000 + 70_000)
    expect(isBalanceConsistent(1_178_000, living)).toBe(true)
    expect(isBalanceConsistent(1_177_999, living)).toBe(false)

    const saving = computeBalance({ id: 'saving', subtype: 'installment', openingBalance: 0 }, s)
    expect(saving).toBe(500_000 + 100_000 + 30_000)
  })

  it('잔액 맞추기(adjust)는 차이만큼 더하거나 뺀다', () => {
    const s: BalanceSources = {
      ...empty,
      transfers: [
        { kind: 'adjust', fromAccountId: null, toAccountId: 'emergency', amount: 1_234 },
        { kind: 'adjust', fromAccountId: null, toAccountId: 'invest', amount: -50_000 },
      ],
    }
    expect(computeBalance({ id: 'emergency', subtype: 'emergency', openingBalance: 1_000_000 }, s)).toBe(1_001_234)
    expect(computeBalance({ id: 'invest', subtype: 'invest', openingBalance: 800_000 }, s)).toBe(750_000)
  })

  it('고정비 통장은 납부 체크한 실제 금액만큼 줄어든다', () => {
    const s: BalanceSources = {
      ...empty,
      distributions: [{ accountId: 'fixed', amount: 700_000, checked: true }],
      fixedPayments: [
        { paid: true, paidAmount: 500_000 },
        { paid: true, paidAmount: 57_300 },
        { paid: false, paidAmount: 0 },
      ],
    }
    expect(computeBalance({ id: 'fixed', subtype: 'fixed', openingBalance: 0 }, s)).toBe(142_700)
  })

  it('대출 남은 원금: 시작 원금 − 원금 상환분 − 추가 상환 ± 잔액 맞추기', () => {
    const s: BalanceSources = {
      ...empty,
      distributions: [
        { accountId: 'loan', amount: 88_849, checked: true, principalPart: 78_849 },
        { accountId: 'loan', amount: 88_849, checked: false, principalPart: 79_637 },
      ],
      transfers: [
        { kind: 'extraRepayment', fromAccountId: 'living', toAccountId: 'loan', amount: 100_000 },
        { kind: 'adjust', fromAccountId: null, toAccountId: 'loan', amount: 12 },
      ],
    }
    expect(computeLoanPrincipal({ accountId: 'loan', startPrincipal: 1_000_000 }, s)).toBe(821_163)
  })
})
