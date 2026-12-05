import { describe, expect, it } from 'vitest'
import { applyPreset, checkStep5, draftAllocationResult, emptyDraft, newDraftAccount, type OnboardingDraft } from './draft'
import { buildOnboardingRecords } from './finish'

const today = '2026-12-05' // 월급일 25일 → 이번 주기 11/25~12/24, 대표 달 12월

function sampleDraft(): OnboardingDraft {
  const loan = { ...newDraftAccount('debt'), name: '학자금', balance: 1_000_000, rate: 12, loanMonths: 12 }
  const saving = { ...newDraftAccount('installment'), name: '여행 적금', balance: 300_000, rate: 3 }
  const deposit = { ...newDraftAccount('deposit'), name: '정기예금', balance: 5_000_000, maturityDate: '2027-06-30' }
  return {
    ...emptyDraft(),
    netPay: 2_500_000,
    payday: 25,
    livingBalance: 200_000,
    accounts: [loan, saving, deposit],
    monthlyFixed: [{ id: 'm1', name: '월세', amount: 500_000, dueDay: 1 }],
    annualEnabled: true,
    annualFixed: [{ id: 'a1', name: '자동차보험', amount: 600_000, dueMonth: 3 }],
  }
}

describe('프리셋 적용', () => {
  it('기존 적금은 그대로 쓰고, 없는 비상금·자유 통장은 자동으로 만든다', () => {
    const d = applyPreset(sampleDraft(), 'starter', today)
    // 고정비 650,000 (월세 500,000 + 자동차보험 150,000), 대출 88,849 → 나머지 1,761,151
    const auto = d.accounts.filter((a) => a.auto)
    expect(auto.map((a) => a.subtype).sort()).toEqual(['emergency', 'free'])
    const saving = d.accounts.find((a) => a.name === '여행 적금')!
    expect(d.allocation[saving.id]).toBe(440_000) // 25% → 440,287 → 내림
    expect(d.allocation.fixed).toBe(650_000)
    expect(draftAllocationResult(d, today).canSave).toBe(true)
    expect(checkStep5(d, today)).toEqual([])
  })

  it('프리셋을 바꾸면 이전 프리셋이 만든 통장을 정리한다', () => {
    const once = applyPreset(sampleDraft(), 'aggressive', today)
    expect(once.accounts.filter((a) => a.auto).map((a) => a.subtype).sort()).toEqual(['emergency', 'free', 'invest'])
    const twice = applyPreset(once, 'custom', today)
    expect(twice.accounts.filter((a) => a.auto)).toEqual([])
    expect(twice.allocation.living).toBe(2_500_000 - 650_000 - 88_849)
  })

  it('합계가 안 맞으면 안내 문구', () => {
    const d = applyPreset(sampleDraft(), 'starter', today)
    const less = { ...d, allocation: { ...d.allocation, living: (d.allocation.living ?? 0) - 12_000 } }
    expect(checkStep5(less, today)).toEqual(['아직 12,000원이 남았어요. 남은 돈도 통장에 나눠 주세요.'])
  })
})

describe('온보딩 완료 시 저장할 내용', () => {
  it('통장·대출·분배 규칙·고정비·카테고리를 만든다', () => {
    let n = 0
    const r = buildOnboardingRecords(applyPreset(sampleDraft(), 'starter', today), today, () => `id${++n}`)

    expect(r.salaryProfile.history).toEqual([{ effectiveFrom: '2026-11-25', netPay: 2_500_000, payday: 25, weekendAdjust: true }])

    const bySubtype = (s: string) => r.accounts.filter((a) => a.subtype === s)
    expect(bySubtype('living')[0]).toMatchObject({ openingBalance: 200_000, deletable: false, kind: 'cash' })
    expect(bySubtype('fixed')[0]).toMatchObject({ openingBalance: 0, deletable: false })
    expect(bySubtype('free')[0].kind).toBe('cash')
    expect(bySubtype('installment')[0]).toMatchObject({ openingBalance: 300_000, interestType: 'simple', kind: 'saving' })
    expect(bySubtype('deposit')[0].maturityDate).toBe('2027-06-30')

    const loanAccount = bySubtype('debt')[0]
    expect(r.loans).toEqual([
      {
        accountId: loanAccount.id,
        startPrincipal: 1_000_000,
        principal: 1_000_000,
        rate: 12,
        method: 'amortized',
        monthlyPayment: 88_849,
        remainingMonths: 12,
        totalInterestPaid: 0,
        totalPrincipalPaid: 0,
      },
    ])

    // 분배 규칙: 예금은 빠지고 합계 = 실수령액
    const total = r.allocationRule.items.reduce((s, i) => s + i.amount, 0)
    expect(total).toBe(2_500_000)
    expect(r.allocationRule.items.some((i) => i.accountId === bySubtype('deposit')[0].id)).toBe(false)

    expect(r.fixedExpenses.map((f) => [f.kind, f.name, f.amount])).toEqual([
      ['monthly', '월세', 500_000],
      ['annual', '자동차보험', 600_000],
    ])
    expect(r.categories.find((c) => c.isFallback)?.name).toBe('기타')
    expect(r.salaryProfile.minLivingCost).toBe(r.allocationRule.items.find((i) => i.accountId === bySubtype('living')[0].id)!.amount)
  })
})
