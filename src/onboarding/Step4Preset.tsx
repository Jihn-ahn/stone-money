import { Card } from '../components/ui'
import { PRESET_RATIOS, presetAmounts, type PresetId } from '../lib/allocation'
import type { DateStr } from '../lib/date'
import { toKoreanUnit } from '../lib/money'
import { applyPreset, draftFixedTotal, draftLoanMinimums, type OnboardingDraft } from './draft'
import type { UpdateDraft } from './OnboardingPage'

const PRESETS: { id: PresetId; title: string; desc: string }[] = [
  { id: 'starter', title: '사회초년생 기본형', desc: '처음 시작하기 좋은 균형형' },
  { id: 'aggressive', title: '공격적 저축형', desc: '생활비를 줄이고 빠르게 모으고 싶을 때' },
  { id: 'stable', title: '안정형 (비상금 먼저)', desc: '비상금부터 든든하게. 비상금 목표를 채우면 적금으로 옮기기를 추천해요' },
  { id: 'custom', title: '직접 설정', desc: '전부 생활비에 넣은 상태에서 내가 직접 나눠요' },
]

const ROLE_LABELS = { living: '생활비', installment: '적금', invest: '투자', emergency: '비상금', free: '자유' } as const

export default function Step4Preset({ draft, update, today }: { draft: OnboardingDraft; update: UpdateDraft; today: DateStr }) {
  const fixed = draftFixedTotal(draft, today)
  const loanTotal = Object.values(draftLoanMinimums(draft)).reduce((s, v) => s + v, 0)
  const base = (draft.netPay ?? 0) - fixed - loanTotal

  return (
    <>
      <p className="text-stone-600">
        월급에서 고정비{loanTotal > 0 ? '와 대출 상환액' : ''}을 뺀 <strong>{toKoreanUnit(Math.max(0, base))}</strong>을 어떻게 나눌지 골라 주세요.
        다음 단계에서 자유롭게 고칠 수 있어요.
      </p>
      {PRESETS.map((p) => {
        const selected = draft.preset === p.id
        const r = presetAmounts(p.id, { netPay: draft.netPay ?? 0, fixedTotal: fixed, loanMinimumTotal: loanTotal })
        const ratios = PRESET_RATIOS[p.id]
        return (
          <button key={p.id} type="button" className="text-left" onClick={() => update((d) => applyPreset(d, p.id, today))}>
            <Card className={`flex flex-col gap-2 border-2 ${selected ? 'border-emerald-600' : 'border-transparent'}`}>
              <div className="flex items-center justify-between">
                <span className="text-lg font-semibold">{p.title}</span>
                {selected && <span className="text-sm font-medium text-emerald-700">선택됨</span>}
              </div>
              <span className="text-sm text-stone-600">{p.desc}</span>
              {p.id !== 'custom' && r.ok && (
                <ul className="mt-1 flex flex-wrap gap-1.5 text-sm">
                  {(Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[])
                    .filter((role) => ratios[role] > 0)
                    .map((role) => (
                      <li key={role} className="rounded-full bg-stone-100 px-2.5 py-1">
                        {ROLE_LABELS[role]} {ratios[role]}% · {toKoreanUnit(r.amounts[role])}
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          </button>
        )
      })}
      <p className="text-sm text-stone-500">필요한 통장(적금·비상금 등)이 없으면 자동으로 만들어요. 이름은 나중에 바꿀 수 있어요.</p>
    </>
  )
}
