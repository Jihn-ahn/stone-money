// 온보딩 완료: 임시 저장본을 실제 표들의 행으로 바꾸고 한 번에 저장한다.

import { db } from '../db/db'
import type { Account, AllocationRule, Category, FixedExpense, Loan, SalaryProfile } from '../db/types'
import type { DateStr } from '../lib/date'
import { cycleContaining } from '../lib/payCycle'
import { allocationRows, loanMonthlyPayment, type DraftAccount, type OnboardingDraft } from './draft'

const DEFAULT_CATEGORIES = ['식비', '교통', '쇼핑', '문화', '의료', '경조사', '기타']

function interestTypeOf(a: DraftAccount): Account['interestType'] {
  if (a.subtype === 'installment') return 'simple'
  if (a.subtype === 'invest' || a.subtype === 'emergency') return 'monthlyCompound'
  return 'none'
}

/** 입력한 통장 하나를 저장할 통장(+대출) 행으로 바꾼다. 온보딩과 설정 > 통장 추가에서 같이 쓴다. */
export function draftToRecords(a: DraftAccount, id: string, order: number): { account: Account; loan?: Loan } {
  const isDebt = a.subtype === 'debt'
  const opening = isDebt ? 0 : (a.balance ?? 0)
  const account: Account = {
    id,
    name: a.name.trim() || (isDebt ? '대출' : '통장'),
    order,
    kind: a.subtype === 'free' ? 'cash' : 'saving',
    subtype: a.subtype,
    productName: a.productName.trim() || undefined,
    rate: a.rate ?? 0,
    interestType: interestTypeOf(a),
    openingBalance: opening,
    balance: opening,
    maturityDate: a.maturityDate || undefined,
    status: 'active',
    deletable: true,
  }
  if (!isDebt) return { account }
  return {
    account,
    loan: {
      accountId: id,
      startPrincipal: a.balance ?? 0,
      principal: a.balance ?? 0,
      rate: a.rate ?? 0,
      method: a.loanMethod,
      monthlyPayment: loanMonthlyPayment(a) ?? 0,
      remainingMonths: a.loanMethod === 'amortized' ? (a.loanMonths ?? undefined) : undefined,
      totalInterestPaid: 0,
      totalPrincipalPaid: 0,
    },
  }
}

/** 저장할 행들을 만든다 (DB에 쓰지 않는 순수 함수, 테스트용) */
export function buildOnboardingRecords(d: OnboardingDraft, today: DateStr, newId: () => string = () => crypto.randomUUID()) {
  const cycle = cycleContaining(today, { payday: d.payday!, weekendAdjust: d.weekendAdjust })
  const ids: Record<string, string> = { living: newId(), fixed: newId() }

  const living = d.allocation.living ?? 0
  const salaryProfile: SalaryProfile = {
    id: 'me',
    history: [{ effectiveFrom: cycle.start, netPay: d.netPay!, payday: d.payday!, weekendAdjust: d.weekendAdjust }],
    minLivingCost: living,
  }

  const cash = (id: string, name: string, subtype: 'living' | 'fixed', opening: number, order: number): Account => ({
    id,
    name,
    order,
    kind: 'cash',
    subtype,
    rate: 0,
    interestType: 'none',
    openingBalance: opening,
    balance: opening,
    status: 'active',
    deletable: false,
  })

  const accounts: Account[] = [
    cash(ids.living, '생활비 통장', 'living', d.livingBalance ?? 0, 0),
    cash(ids.fixed, '고정비 통장', 'fixed', 0, 1),
  ]
  const loans: Loan[] = []

  d.accounts.forEach((a, i) => {
    const id = newId()
    ids[a.id] = id
    const r = draftToRecords(a, id, i + 2)
    accounts.push(r.account)
    if (r.loan) loans.push(r.loan)
  })

  const allocationRule: AllocationRule = {
    id: newId(),
    effectiveFrom: cycle.start,
    items: allocationRows(d).map((r) => ({ accountId: ids[r.key], amount: d.allocation[r.key] ?? 0 })),
  }

  const fixedExpenses: FixedExpense[] = []
  if (d.fixedMode === 'lumpSum') {
    if ((d.lumpSum ?? 0) > 0) {
      fixedExpenses.push({ id: newId(), name: '고정비 합계', order: 0, active: true, kind: 'lumpSum', amount: d.lumpSum! })
    }
  } else {
    d.monthlyFixed.forEach((m, i) =>
      fixedExpenses.push({ id: newId(), name: m.name.trim(), order: i, active: true, kind: 'monthly', amount: m.amount!, dueDay: m.dueDay! }),
    )
    if (d.annualEnabled) {
      d.annualFixed.forEach((a, i) =>
        fixedExpenses.push({
          id: newId(),
          name: a.name.trim(),
          order: d.monthlyFixed.length + i,
          active: true,
          kind: 'annual',
          amount: a.amount!,
          dueMonth: a.dueMonth!,
        }),
      )
    }
  }

  const categories: Category[] = DEFAULT_CATEGORIES.map((name, i) => ({ id: newId(), name, order: i, isFallback: name === '기타' }))

  return { salaryProfile, accounts, loans, allocationRule, fixedExpenses, categories }
}

/** 한 트랜잭션으로 저장: 중간에 실패하면 아무것도 바뀌지 않는다 */
export async function finishOnboarding(d: OnboardingDraft, today: DateStr): Promise<void> {
  const r = buildOnboardingRecords(d, today)
  await db.transaction(
    'rw',
    [db.salaryProfile, db.accounts, db.loans, db.allocationRules, db.fixedExpenses, db.categories, db.settings],
    async () => {
      await db.salaryProfile.put(r.salaryProfile)
      await db.accounts.bulkPut(r.accounts)
      await db.loans.bulkPut(r.loans)
      await db.allocationRules.put(r.allocationRule)
      await db.fixedExpenses.bulkPut(r.fixedExpenses)
      await db.categories.bulkPut(r.categories)
      await db.settings.update('app', { onboardingStep: 'done', onboardingDraft: undefined })
    },
  )
}
