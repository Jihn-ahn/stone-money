import { AllocationEditor, AllocationSummary } from '../components/AllocationEditor'
import { Button } from '../components/ui'
import type { DateStr } from '../lib/date'
import {
  allocationRows,
  draftAllocationResult,
  draftFixedTotal,
  draftLoanMinimums,
  newDraftAccount,
  SAVING_LABELS,
  type DraftKind,
  type OnboardingDraft,
} from './draft'
import type { UpdateDraft } from './OnboardingPage'

const ADDABLE: DraftKind[] = ['free', 'installment', 'invest', 'emergency']

export default function Step5Allocation({ draft, update, today }: { draft: OnboardingDraft; update: UpdateDraft; today: DateStr }) {
  const netPay = draft.netPay ?? 0
  const result = draftAllocationResult(draft, today)

  const setAmount = (key: string, value: number | null) => update((d) => ({ ...d, allocation: { ...d.allocation, [key]: value } }))
  const rename = (id: string, name: string) => update((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? { ...a, name } : a)) }))
  const remove = (id: string) =>
    update((d) => {
      const { [id]: _removed, ...allocation } = d.allocation
      return { ...d, accounts: d.accounts.filter((a) => a.id !== id), allocation }
    })
  const add = (kind: DraftKind) =>
    update((d) => {
      const a = newDraftAccount(kind, true)
      return { ...d, accounts: [...d.accounts, a], allocation: { ...d.allocation, [a.id]: 0 } }
    })
  const fillRemainder = () =>
    update((d) => ({ ...d, allocation: { ...d.allocation, living: (d.allocation.living ?? 0) + Math.max(0, result.remaining) } }))

  // 앱이 새로 만드는 통장(프리셋·여기서 추가)만 이름 변경·삭제 가능. 2단계에서 등록한 통장은 2단계에서 고친다.
  const rows = allocationRows(draft).map((row) => {
    const account = draft.accounts.find((a) => a.id === row.key)
    if (!account?.auto) return row
    return { ...row, onRename: (name: string) => rename(account.id, name), onRemove: () => remove(account.id) }
  })

  return (
    <>
      <div className="sticky top-[5.75rem] z-[5]">
        <AllocationSummary netPay={netPay} result={result} />
      </div>
      <p className="text-sm text-stone-600">금액을 입력하거나 막대를 움직여 나눠요. 합계가 월 실수령액과 딱 맞아야 다음으로 넘어가요.</p>
      <AllocationEditor
        netPay={netPay}
        rows={rows}
        values={draft.allocation}
        onChange={setAmount}
        result={result}
        fixedTotal={draftFixedTotal(draft, today)}
        loanMinimums={draftLoanMinimums(draft)}
        onFillRemainder={fillRemainder}
      />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-stone-700">통장 추가</span>
        <div className="flex flex-wrap gap-2">
          {ADDABLE.map((kind) => (
            <Button key={kind} variant="secondary" onClick={() => add(kind)}>
              + {SAVING_LABELS[kind]}
            </Button>
          ))}
        </div>
      </div>
    </>
  )
}
