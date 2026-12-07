// 설정: 분배·월급 변경 적용, 통장 순서 바꾸기, 통장 삭제 조건, 최소 생활비, 전체 삭제 확인

import type { DateStr } from './date'

export interface HistoryEntry {
  effectiveFrom: DateStr
  netPay: number
  payday: number
  weekendAdjust: boolean
}

/**
 * 월 실수령액을 effective 주기부터 바꾼 월급 이력.
 * 그 뒤에 이미 잡힌 변경(예: 월급일 변경)은 월급일은 그대로 두고 금액만 바꾼다.
 */
export function historyWithNetPay(history: HistoryEntry[], effective: DateStr, netPay: number): HistoryEntry[] {
  const sorted = [...history].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  const base = sorted.filter((h) => h.effectiveFrom <= effective).at(-1) ?? sorted[0]
  const next = sorted.map((h) => (h.effectiveFrom >= effective ? { ...h, netPay } : h))
  if (!next.some((h) => h.effectiveFrom === effective)) {
    next.push({ effectiveFrom: effective, netPay, payday: base.payday, weekendAdjust: base.weekendAdjust })
  }
  return next.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
}

/** 분배 규칙을 effective 주기부터 새 규칙으로 바꾼다 (그 뒤에 있던 규칙은 지운다) */
export function rulesWith<T extends { effectiveFrom: DateStr }>(rules: T[], rule: T): T[] {
  return [...rules.filter((r) => r.effectiveFrom < rule.effectiveFrom), rule]
}

/** 목록에서 한 칸 위(-1)·아래(+1)로 옮긴 순서 */
export function moveInOrder(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return ids
  const next = [...ids]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** 통장을 지울 수 없는 이유 (없으면 null) */
export function accountDeleteBlock(input: { name: string; deletable: boolean; ruleAmount: number; openTransfer: number; linkedGoals?: number }): string | null {
  if (!input.deletable) return `${input.name}은 지울 수 없어요.`
  if (input.ruleAmount > 0) return '분배 설정에서 이 통장 금액을 0원으로 바꾼 뒤 지워 주세요.'
  if (input.openTransfer > 0) return '이번 주기에 아직 체크하지 않은 이체가 있어요. 분배 설정에서 [이번 주기부터]로 0원으로 바꾼 뒤 지워 주세요.'
  if (input.linkedGoals) return `이 통장에 연결된 목표가 ${input.linkedGoals}개 있어요. 목표를 지우거나 다른 통장으로 바꾼 뒤 지워 주세요.`
  return null
}

/** 최소 생활비 검사: 월 실수령액보다 크면 저장하지 않는다 */
export function checkMinLivingCost(value: number | null, netPay: number): string | null {
  if (value === null) return '최소 생활비를 적어 주세요. (없으면 0)'
  if (netPay > 0 && value > netPay) return '최소 생활비가 월 실수령액보다 많아요.'
  return null
}

/** 데이터 전체 삭제 확인 문구 */
export const RESET_PHRASE = '전체 삭제'
export const resetPhraseOk = (input: string) => input.trim() === RESET_PHRASE
