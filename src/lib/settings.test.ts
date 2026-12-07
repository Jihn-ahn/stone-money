import { describe, expect, it } from 'vitest'
import { accountDeleteBlock, checkMinLivingCost, historyWithNetPay, moveInOrder, resetPhraseOk, rulesWith } from './settings'

const h = [
  { effectiveFrom: '2026-11-25', netPay: 2_500_000, payday: 25, weekendAdjust: true },
  { effectiveFrom: '2027-01-10', netPay: 2_500_000, payday: 10, weekendAdjust: true }, // 월급일 변경 예약
]

describe('월급 변경 적용', () => {
  it('다음 주기부터: 새 이력을 넣고, 그 뒤 예약된 변경은 금액만 바꾼다', () => {
    expect(historyWithNetPay(h, '2026-12-25', 2_700_000)).toEqual([
      h[0],
      { effectiveFrom: '2026-12-25', netPay: 2_700_000, payday: 25, weekendAdjust: true },
      { ...h[1], netPay: 2_700_000 },
    ])
  })

  it('이번 주기부터: 같은 날짜 이력이면 금액만 바꾼다', () => {
    expect(historyWithNetPay([h[0]], '2026-11-25', 2_300_000)).toEqual([{ ...h[0], netPay: 2_300_000 }])
  })
})

describe('분배 규칙 적용', () => {
  it('적용일 이후 규칙은 지우고 새 규칙을 넣는다', () => {
    const rules = [
      { effectiveFrom: '2026-11-25', id: 'a' },
      { effectiveFrom: '2026-12-25', id: 'b' },
    ]
    expect(rulesWith(rules, { effectiveFrom: '2026-12-25', id: 'c' }).map((r) => r.id)).toEqual(['a', 'c'])
    expect(rulesWith(rules, { effectiveFrom: '2026-11-25', id: 'd' }).map((r) => r.id)).toEqual(['d'])
  })
})

describe('통장 순서', () => {
  it('위·아래로 한 칸, 끝에서는 그대로', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveInOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(moveInOrder(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
    expect(moveInOrder(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
  })
})

describe('통장 삭제 조건', () => {
  const ok = { name: '여행 적금', deletable: true, ruleAmount: 0, openTransfer: 0 }
  it('생활비·고정비는 못 지운다', () => {
    expect(accountDeleteBlock({ ...ok, name: '생활비 통장', deletable: false })).toBe('생활비 통장은 지울 수 없어요.')
  })
  it('분배 금액이 남아 있거나, 이번 주기 미체크 이체가 있으면 못 지운다', () => {
    expect(accountDeleteBlock({ ...ok, ruleAmount: 100_000 })).toContain('0원으로 바꾼 뒤')
    expect(accountDeleteBlock({ ...ok, openTransfer: 100_000 })).toContain('이번 주기')
    expect(accountDeleteBlock({ ...ok, linkedGoals: 2 })).toContain('연결된 목표가 2개')
    expect(accountDeleteBlock(ok)).toBeNull()
  })
})

describe('기본 설정', () => {
  it('최소 생활비는 비울 수 없고 실수령액보다 클 수 없다', () => {
    expect(checkMinLivingCost(null, 2_500_000)).not.toBeNull()
    expect(checkMinLivingCost(2_600_000, 2_500_000)).toBe('최소 생활비가 월 실수령액보다 많아요.')
    expect(checkMinLivingCost(0, 2_500_000)).toBeNull()
    expect(checkMinLivingCost(800_000, 2_500_000)).toBeNull()
  })
  it("전체 삭제는 '전체 삭제'를 그대로 적어야 한다", () => {
    expect(resetPhraseOk(' 전체 삭제 ')).toBe(true)
    expect(resetPhraseOk('전체삭제')).toBe(false)
    expect(resetPhraseOk('')).toBe(false)
  })
})
