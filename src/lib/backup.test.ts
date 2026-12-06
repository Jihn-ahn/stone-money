import { describe, expect, it } from 'vitest'
import { backupFileName, backupSummary, makeBackup, parseBackup, TABLE_NAMES, type BackupData } from './backup'

const empty = Object.fromEntries(TABLE_NAMES.map((t) => [t, []])) as unknown as BackupData
const data: BackupData = {
  ...empty,
  salaryProfile: [{ id: 'me', history: [{ effectiveFrom: '2026-11-25', netPay: 2_500_000, payday: 25, weekendAdjust: true }], minLivingCost: 800_000 }],
  settings: [{ id: 'app', onboardingStep: 'done', dismissedBanners: [] }],
  accounts: [
    { id: 'a1', name: '생활비 통장', order: 0, kind: 'cash', subtype: 'living', rate: 0, balance: 100_000, status: 'active', deletable: false, extra: 'ok' },
    { id: 'a2', name: '끝난 적금', order: 1, kind: 'saving', subtype: 'installment', rate: 3.5, balance: 0, status: 'matured', deletable: true },
  ],
  transactions: [{ id: 't1', accountId: 'a1', categoryId: 'c1', amount: 12_000, date: '2026-12-01' }],
}
const file = makeBackup(data, '2026-12-07T01:00:00.000Z')

describe('백업 파일 만들기', () => {
  it('앱 이름·버전·만든 때·데이터를 담는다', () => {
    expect(file).toMatchObject({ appName: 'jogakdon', schemaVersion: 1, exportedAt: '2026-12-07T01:00:00.000Z' })
    expect(backupFileName('2026-12-07')).toBe('조각돈_백업_2026-12-07.json')
  })
})

describe('백업 파일 검사', () => {
  it('정상 파일은 그대로 읽는다 (모르는 칸도 남긴다)', () => {
    const r = parseBackup(JSON.stringify(file))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.backup.data.accounts[0].extra).toBe('ok')
  })
  it('JSON이 아니면 읽을 수 없다고 알려 준다', () => {
    expect(parseBackup('hello')).toEqual({ ok: false, error: expect.stringContaining('읽을 수 없어요') })
  })
  it('다른 앱 파일이면 막는다', () => {
    expect(parseBackup(JSON.stringify({ ...file, appName: 'other' }))).toEqual({ ok: false, error: expect.stringContaining('조각돈 백업 파일이 아니에요') })
  })
  it('더 새 버전 파일이면 막는다', () => {
    expect(parseBackup(JSON.stringify({ ...file, schemaVersion: 2 }))).toEqual({ ok: false, error: expect.stringContaining('더 새 버전') })
  })
  it('기록이 잘못됐으면 어느 표 몇 번째인지 알려 준다', () => {
    const bad = { ...file, data: { ...data, transactions: [data.transactions[0], { id: 't2', accountId: 'a1', categoryId: 'c1', amount: 1.5, date: '2026-12-01' }] } }
    expect(parseBackup(JSON.stringify(bad))).toEqual({ ok: false, error: "백업 파일의 '지출 기록' 2번째 기록이 올바르지 않아요. 파일이 손상됐을 수 있어요." })
  })
  it('월급 정보가 없으면 막는다', () => {
    expect(parseBackup(JSON.stringify({ ...file, data: { ...data, salaryProfile: [] } })).ok).toBe(false)
  })
  it('없는 표는 빈 표로 본다', () => {
    const { goals: _goals, ...rest } = data
    const r = parseBackup(JSON.stringify({ ...file, data: rest }))
    expect(r.ok && r.backup.data.goals).toEqual([])
  })
})

describe('복원 미리보기', () => {
  it('사용 중인 통장 수, 목표 수, 지출 기록 수', () => {
    expect(backupSummary(file)).toEqual({ exportedAt: '2026-12-07T01:00:00.000Z', accounts: 1, goals: 0, transactions: 1 })
  })
})
