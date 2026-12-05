// IndexedDB(브라우저 안 데이터베이스)를 Dexie로 연다.
// 구조가 바뀌면 version(2)...를 추가하고 upgrade로 기존 데이터를 옮긴다.

import Dexie, { type EntityTable } from 'dexie'
import type {
  Account,
  AllocationRule,
  Category,
  Distribution,
  ExtraIncome,
  FixedExpense,
  FixedPayment,
  Goal,
  Loan,
  PayCycle,
  SalaryProfile,
  Settings,
  Transaction,
  Transfer,
} from './types'

export const db = new Dexie('jogakdon') as Dexie & {
  salaryProfile: EntityTable<SalaryProfile, 'id'>
  payCycles: EntityTable<PayCycle, 'id'>
  accounts: EntityTable<Account, 'id'>
  loans: EntityTable<Loan, 'accountId'>
  allocationRules: EntityTable<AllocationRule, 'id'>
  distributions: EntityTable<Distribution, 'id'>
  fixedExpenses: EntityTable<FixedExpense, 'id'>
  fixedPayments: EntityTable<FixedPayment, 'id'>
  transactions: EntityTable<Transaction, 'id'>
  transfers: EntityTable<Transfer, 'id'>
  extraIncomes: EntityTable<ExtraIncome, 'id'>
  goals: EntityTable<Goal, 'id'>
  categories: EntityTable<Category, 'id'>
  settings: EntityTable<Settings, 'id'>
}

db.version(1).stores({
  salaryProfile: 'id',
  payCycles: 'id',
  accounts: 'id, order',
  loans: 'accountId',
  allocationRules: 'id, effectiveFrom',
  distributions: 'id, cycleId, accountId',
  fixedExpenses: 'id, order',
  fixedPayments: 'id, cycleId, fixedExpenseId',
  transactions: 'id, accountId, date, categoryId',
  transfers: 'id, date, fromAccountId, toAccountId',
  extraIncomes: 'id, date',
  goals: 'id, priority',
  categories: 'id, order',
  settings: 'id',
})

/** 설정 행을 읽는다. 처음 실행이면 기본값을 만든다. */
export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('app')
  if (s) return s
  const fresh: Settings = { id: 'app', onboardingStep: 1, dismissedBanners: [] }
  await db.settings.put(fresh)
  return fresh
}

/** 브라우저에 '이 데이터는 지우지 말아 주세요' 요청. 결과는 설정 화면에 표시한다. */
export async function requestPersistentStorage(): Promise<void> {
  if (!navigator.storage?.persist) return
  const granted = (await navigator.storage.persisted()) || (await navigator.storage.persist())
  await getSettings()
  await db.settings.update('app', { persistGranted: granted })
}
