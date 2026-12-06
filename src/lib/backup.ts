// 백업 파일(JSON): 만들기, 검사(zod), 미리보기 요약

import { z } from 'zod'

export const APP_NAME = 'jogakdon'
export const SCHEMA_VERSION = 1

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const won = z.int()
const id = z.string().min(1)

/** 표마다 꼭 있어야 하는 칸만 검사한다 (나중에 생긴 칸은 그대로 통과) */
const TABLES = {
  salaryProfile: z.looseObject({
    id: z.literal('me'),
    history: z.array(z.looseObject({ effectiveFrom: date, netPay: won, payday: z.int().min(1).max(31), weekendAdjust: z.boolean() })).min(1),
    minLivingCost: won,
  }),
  payCycles: z.looseObject({ id: date, endDate: date, salary: won, closed: z.boolean() }),
  accounts: z.looseObject({
    id,
    name: z.string(),
    order: z.number(),
    kind: z.enum(['cash', 'saving']),
    subtype: z.string(),
    rate: z.number(),
    balance: won,
    status: z.enum(['active', 'matured']),
    deletable: z.boolean(),
  }),
  loans: z.looseObject({ accountId: id, principal: won, rate: z.number(), monthlyPayment: won }),
  allocationRules: z.looseObject({ id, effectiveFrom: date, items: z.array(z.looseObject({ accountId: id, amount: won })) }),
  distributions: z.looseObject({ id, cycleId: date, accountId: id, amount: won, checked: z.boolean() }),
  fixedExpenses: z.looseObject({ id, name: z.string(), order: z.number(), active: z.boolean(), kind: z.enum(['monthly', 'annual', 'lumpSum']), amount: won }),
  fixedPayments: z.looseObject({ id, cycleId: date, fixedExpenseId: id, plannedAmount: won, paid: z.boolean(), paidAmount: won }),
  transactions: z.looseObject({ id, accountId: id, categoryId: id, amount: won, date }),
  transfers: z.looseObject({ id, kind: z.string(), fromAccountId: id.nullable(), toAccountId: id.nullable(), amount: won, date }),
  extraIncomes: z.looseObject({ id, date, amount: won }),
  goals: z.looseObject({ id, name: z.string(), priority: z.number(), targetAmount: won, accountId: id }),
  categories: z.looseObject({ id, name: z.string(), order: z.number(), isFallback: z.boolean() }),
  settings: z.looseObject({ id: z.literal('app'), onboardingStep: z.union([z.int(), z.literal('done')]), dismissedBanners: z.array(z.string()) }),
}

export type TableName = keyof typeof TABLES
export const TABLE_NAMES = Object.keys(TABLES) as TableName[]

const TABLE_LABELS: Record<TableName, string> = {
  salaryProfile: '월급 정보',
  payCycles: '급여 주기',
  accounts: '통장',
  loans: '대출',
  allocationRules: '분배 규칙',
  distributions: '분배 기록',
  fixedExpenses: '고정비 항목',
  fixedPayments: '고정비 납부 기록',
  transactions: '지출 기록',
  transfers: '이체 기록',
  extraIncomes: '추가 수입',
  goals: '목표',
  categories: '카테고리',
  settings: '앱 설정',
}

export type BackupData = Record<TableName, Record<string, unknown>[]>

export interface BackupFile {
  appName: typeof APP_NAME
  schemaVersion: number
  exportedAt: string
  data: BackupData
}

export function makeBackup(data: BackupData, exportedAt: string): BackupFile {
  return { appName: APP_NAME, schemaVersion: SCHEMA_VERSION, exportedAt, data }
}

export const backupFileName = (today: string) => `조각돈_백업_${today}.json`

export type ParseResult = { ok: true; backup: BackupFile } | { ok: false; error: string }

/** 백업 파일 글자를 읽어 검사한다. 잘못됐으면 무엇이 문제인지 쉬운 말로 알려 준다. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: '백업 파일을 읽을 수 없어요. 조각돈에서 내보낸 .json 파일인지 확인해 주세요.' }
  }
  const head = z.looseObject({ appName: z.string(), schemaVersion: z.int(), exportedAt: z.string(), data: z.record(z.string(), z.unknown()) }).safeParse(raw)
  if (!head.success || head.data.appName !== APP_NAME) {
    return { ok: false, error: '조각돈 백업 파일이 아니에요. 조각돈 설정 > 백업·복원에서 내보낸 파일을 골라 주세요.' }
  }
  if (head.data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, error: '더 새 버전의 조각돈에서 만든 파일이에요. 앱을 새로 고친 뒤 다시 시도해 주세요.' }
  }
  // 이전 버전 파일 변환은 구조가 바뀔 때(schemaVersion 2부터) 여기서 한다.

  const data = {} as BackupData
  for (const name of TABLE_NAMES) {
    const rows = head.data.data[name] ?? []
    const parsed = z.array(TABLES[name]).safeParse(rows)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const index = typeof issue.path[0] === 'number' ? `${issue.path[0] + 1}번째 ` : ''
      return { ok: false, error: `백업 파일의 '${TABLE_LABELS[name]}' ${index}기록이 올바르지 않아요. 파일이 손상됐을 수 있어요.` }
    }
    data[name] = parsed.data as Record<string, unknown>[]
  }
  if (data.salaryProfile.length !== 1 || data.settings.length !== 1) {
    return { ok: false, error: '백업 파일에 월급 정보나 앱 설정이 없어요. 파일이 손상됐을 수 있어요.' }
  }
  return { ok: true, backup: { appName: APP_NAME, schemaVersion: SCHEMA_VERSION, exportedAt: head.data.exportedAt, data } }
}

/** 복원 미리보기: 백업 날짜, 통장 수, 목표 수, 지출 기록 수 */
export function backupSummary(b: BackupFile): { exportedAt: string; accounts: number; goals: number; transactions: number } {
  return {
    exportedAt: b.exportedAt,
    accounts: b.data.accounts.filter((a) => a.status === 'active').length,
    goals: b.data.goals.length,
    transactions: b.data.transactions.length,
  }
}
