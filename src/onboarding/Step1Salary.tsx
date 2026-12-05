import { Card, Field, MoneyInput, Select, Toggle } from '../components/ui'
import { parseDate, type DateStr } from '../lib/date'
import { cycleContaining } from '../lib/payCycle'
import type { OnboardingDraft } from './draft'
import type { UpdateDraft } from './OnboardingPage'

const PAYDAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: i + 1,
  label: i + 1 === 31 ? '31일 (말일)' : `${i + 1}일`,
}))

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

export default function Step1Salary({ draft, update, today }: { draft: OnboardingDraft; update: UpdateDraft; today: DateStr }) {
  const cycle = draft.payday ? cycleContaining(today, { payday: draft.payday, weekendAdjust: draft.weekendAdjust }) : null

  return (
    <>
      <p className="text-stone-600">매달 통장에 실제로 들어오는 월급을 알려 주세요. 이 금액을 통장별로 나눠요.</p>
      <Card className="flex flex-col gap-4">
        <Field label="월 실수령액" hint="세금·보험료를 떼고 실제로 받는 금액이에요.">
          <MoneyInput value={draft.netPay} onChange={(v) => update((d) => ({ ...d, netPay: v }))} placeholder="예: 2,500,000" />
        </Field>
        <Field label="월급일" hint={draft.payday && draft.payday >= 29 ? '그 날짜가 없는 달은 말일을 월급일로 봐요.' : undefined}>
          <Select value={draft.payday} options={PAYDAY_OPTIONS} placeholder="월급일 고르기" onChange={(v) => update((d) => ({ ...d, payday: v }))} />
        </Field>
        <div>
          <Toggle
            label="월급일이 주말이면 직전 금요일로"
            checked={draft.weekendAdjust}
            onChange={(v) => update((d) => ({ ...d, weekendAdjust: v }))}
          />
          <p className="text-sm text-stone-500">공휴일은 월급날 화면에서 그때그때 날짜를 바꿀 수 있어요.</p>
        </div>
      </Card>
      {cycle && (
        <Card className="bg-emerald-50 text-emerald-900">
          <p className="text-sm">이 앱의 '한 달'은 월급일부터 다음 월급일 전날까지예요.</p>
          <p className="mt-1 font-semibold">
            이번 주기: {short(cycle.start)} ~ {short(cycle.end)}
          </p>
        </Card>
      )}
    </>
  )
}
