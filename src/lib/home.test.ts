import { describe, expect, it } from 'vitest'
import { buildBanners, netWorth, savingsRate, type BannerInput } from './home'

describe('순자산', () => {
  it('대출 통장 잔액은 빼고, 대출 원금을 뺀다', () => {
    const r = netWorth(
      [
        { subtype: 'living', balance: 500_000 },
        { subtype: 'installment', balance: 1_200_000 },
        { subtype: 'debt', balance: 0 },
      ],
      [3_000_000],
    )
    expect(r).toEqual({ assets: 1_700_000, debt: 3_000_000, net: -1_300_000 })
  })
})

describe('저축률', () => {
  it('저축형 배분 + 대출 원금 상환분 ÷ 실수령액', () => {
    const rate = savingsRate(
      [
        { subtype: 'living', amount: 1_000_000 },
        { subtype: 'installment', amount: 400_000 },
        { subtype: 'emergency', amount: 100_000 },
        { subtype: 'debt', amount: 120_000, principalPart: 100_000 },
        { subtype: 'fixed', amount: 380_000 },
      ],
      2_000_000,
    )
    expect(rate).toBe(0.3)
  })

  it('월급이 0이면 0', () => {
    expect(savingsRate([{ subtype: 'installment', amount: 1 }], 0)).toBe(0)
  })
})

describe('알림 배너', () => {
  const base: BannerInput = {
    today: '2026-12-25',
    current: { id: '2026-12-25', uncheckedCount: 0 },
    previousUnchecked: null,
    fixedDue: [],
    closingCycleId: null,
    annualDue: [],
    maturities: [],
    fixedAccountId: 'fx',
    backupBase: { date: '2026-12-20', never: false },
    installed: true,
    dismissed: [],
  }

  it('아무 일도 없으면 배너 없음', () => {
    expect(buildBanners(base)).toEqual([])
  })

  it('적금 만기: 8일 전은 없음, 7일 전은 남은 날, 당일·지난 뒤는 옮기기 화면으로', () => {
    const at = (maturityDate: string) => buildBanners({ ...base, maturities: [{ accountId: 's', name: '적금', maturityDate }] })
    expect(at('2027-01-02')).toEqual([])
    expect(at('2027-01-01')[0]).toMatchObject({ text: '적금 만기가 7일 남았어요', to: '/accounts/s', priority: 4 })
    expect(at('2026-12-25')[0]).toMatchObject({ text: '적금 만기일이에요. 받은 돈을 옮겨 주세요', to: '/accounts/s/mature' })
    expect(at('2026-12-01')[0].to).toBe('/accounts/s/mature')
  })

  it('월급날 당일 미체크 → 월급날로', () => {
    const b = buildBanners({ ...base, current: { id: '2026-12-25', uncheckedCount: 4 } })
    expect(b).toEqual([{ key: 'payday:2026-12-25', priority: 1, to: '/payday', text: '오늘은 월급날이에요! 통장별로 이체해 주세요 (4개)' }])
  })

  it('고정비 납부일: 3일 안·당일·지남만, 나중이나 납부 완료는 없음', () => {
    const b = buildBanners({
      ...base,
      fixedDue: [
        { expenseId: 'phone', name: '통신비', dueDate: '2026-12-27', status: 'soon' },
        { expenseId: 'rent', name: '월세', dueDate: '2026-12-24', status: 'overdue' },
        { expenseId: 'gym', name: '헬스장', dueDate: '2027-01-10', status: 'later' },
      ],
    })
    expect(b.map((x) => x.text)).toEqual(['월세 납부일이 지났어요. 냈다면 체크해 주세요', '통신비 납부일이 2일 남았어요'])
    expect(b[0].to).toBe('/ledger?a=fx')
  })

  it('우선순위 순으로 최대 3개, 닫은 배너는 빠진다', () => {
    const input: BannerInput = {
      ...base,
      previousUnchecked: { cycleId: '2026-11-25', count: 2 },
      closingCycleId: '2026-11-25',
      annualDue: [{ expenseId: 'car', name: '자동차보험', amount: 600_000, saved: 450_000, paid: false }],
      backupBase: { date: '2026-11-01', never: true },
      installed: false,
    }
    expect(buildBanners(input).map((b) => b.key)).toEqual(['unchecked:2026-11-25', 'closing:2026-11-25', 'annual:car:2026-12-25'])
    const after = buildBanners({ ...input, dismissed: ['unchecked:2026-11-25', 'closing:2026-11-25'] })
    expect(after.map((b) => b.key)).toEqual(['annual:car:2026-12-25', 'backup:never', 'install'])
    expect(after[0].text).toBe('자동차보험 내는 달이에요. 적립이 150,000원 부족해요')
  })

  it('고정비 자동 조정 안내', () => {
    expect(buildBanners({ ...base, current: { id: '2026-12-25', uncheckedCount: 0, fixedAdjust: -37_000 } })[0].text).toBe(
      '연간 지출 적립액이 줄어 37,000원을 생활비 통장으로 돌렸어요',
    )
  })

  it('백업은 14일이 지나야', () => {
    expect(buildBanners({ ...base, backupBase: { date: '2026-12-12', never: false } })).toEqual([])
    expect(buildBanners({ ...base, backupBase: { date: '2026-12-11', never: false } })[0].key).toBe('backup:2026-12-11')
  })
})
