import { describe, expect, it } from 'vitest'
import { balanceAtCycleEnd, closableLeftover, type DatedSources } from './closing'

const nov = { start: '2026-11-25', end: '2026-12-24' }
const living = { id: 'living', openingBalance: 100_000 }

const sources: DatedSources = {
  distributions: [
    { cycleId: '2026-11-25', accountId: 'living', amount: 900_000, checked: true },
    { cycleId: '2026-12-25', accountId: 'living', amount: 900_000, checked: true }, // 다음 주기
    { cycleId: '2026-11-25', accountId: 'free', amount: 100_000, checked: true },
  ],
  transactions: [
    { accountId: 'living', amount: 700_000, date: '2026-12-10' },
    { accountId: 'living', amount: 50_000, date: '2026-12-25' }, // 다음 주기
  ],
  transfers: [
    { kind: 'emergency', fromAccountId: 'em', toAccountId: 'living', amount: 30_000, date: '2026-12-20' },
    { kind: 'adjust', fromAccountId: null, toAccountId: 'living', amount: -10_000, date: '2026-12-21' },
    { kind: 'closing', fromAccountId: 'living', toAccountId: 'saving', amount: 99_000, date: '2026-12-26' }, // 다음 주기
  ],
  extraIncomes: [{ date: '2026-12-01', splits: [{ accountId: 'living', amount: 20_000 }] }],
}

describe('주기 마감 남은 돈', () => {
  it('주기 끝 잔액: 다음 주기 분배·지출·이동은 빼고 계산', () => {
    // 100,000 + 900,000 + 20,000 + 30,000 − 10,000 − 700,000
    expect(balanceAtCycleEnd(living, nov, sources)).toBe(340_000)
  })

  it('[이미 나눴어요] 분배와 체크 안 한 분배는 세지 않는다', () => {
    const s: DatedSources = {
      ...sources,
      distributions: [
        { cycleId: '2026-11-25', accountId: 'living', amount: 900_000, checked: true, preApplied: true },
        { cycleId: '2026-11-25', accountId: 'living', amount: 50_000, checked: false },
      ],
    }
    expect(balanceAtCycleEnd(living, nov, s)).toBe(100_000 + 20_000 + 30_000 - 10_000 - 700_000)
  })

  it('옮길 수 있는 금액은 지금 잔액을 넘지 않고, 0원 아래로 내려가지 않는다', () => {
    expect(closableLeftover(340_000, 1_000_000)).toBe(340_000)
    expect(closableLeftover(340_000, 200_000)).toBe(200_000)
    expect(closableLeftover(-5_000, 200_000)).toBe(0)
  })
})
