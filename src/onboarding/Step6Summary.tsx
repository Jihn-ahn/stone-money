import { Card } from '../components/ui'
import { parseDate, type DateStr } from '../lib/date'
import { formatWon, percentOf } from '../lib/money'
import { cycleContaining } from '../lib/payCycle'
import { allocationRows, draftFixedTotal, SAVING_LABELS, type OnboardingDraft } from './draft'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-stone-600">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}

export default function Step6Summary({ draft, today }: { draft: OnboardingDraft; today: DateStr }) {
  const netPay = draft.netPay ?? 0
  const cycle = cycleContaining(today, { payday: draft.payday!, weekendAdjust: draft.weekendAdjust })
  const deposits = draft.accounts.filter((a) => a.subtype === 'deposit')

  return (
    <>
      <p className="text-stone-600">이대로 시작할까요? 모든 내용은 나중에 설정에서 바꿀 수 있어요.</p>

      <Card>
        <h2 className="mb-1 font-semibold">월급</h2>
        <dl className="text-sm">
          <Row label="월 실수령액" value={formatWon(netPay)} />
          <Row label="월급일" value={`매달 ${draft.payday === 31 ? '말일' : `${draft.payday}일`}${draft.weekendAdjust ? ' (주말이면 금요일)' : ''}`} />
          <Row label="이번 주기" value={`${short(cycle.start)} ~ ${short(cycle.end)}`} />
          <Row label="고정비 합계" value={formatWon(draftFixedTotal(draft, today))} />
        </dl>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">매달 이렇게 나눠요</h2>
        <dl className="text-sm">
          {allocationRows(draft).map((r) => {
            const amount = draft.allocation[r.key] ?? 0
            return <Row key={r.key} label={r.name} value={`${formatWon(amount)} (${percentOf(amount, netPay)}%)`} />
          })}
        </dl>
      </Card>

      {(draft.accounts.length > 0 || (draft.livingBalance ?? 0) > 0) && (
        <Card>
          <h2 className="mb-1 font-semibold">지금 가진 돈</h2>
          <dl className="text-sm">
            <Row label="생활비 통장" value={formatWon(draft.livingBalance ?? 0)} />
            {draft.accounts
              .filter((a) => !a.auto)
              .map((a) => (
                <Row key={a.id} label={`${a.name} (${SAVING_LABELS[a.subtype]})`} value={formatWon(a.balance ?? 0)} />
              ))}
          </dl>
          {deposits.length > 0 && <p className="mt-2 text-sm text-stone-500">예금은 목돈 통장이라 매달 나누는 목록에는 나오지 않아요.</p>}
        </Card>
      )}

      <Card className="bg-emerald-50 text-emerald-950">
        <h2 className="mb-1 font-semibold">홈 화면에 추가하면 앱처럼 쓸 수 있어요</h2>
        <ul className="flex flex-col gap-1 text-sm">
          <li>
            <strong>아이폰(Safari):</strong> 아래쪽 공유 버튼(□↑) → '홈 화면에 추가'
          </li>
          <li>
            <strong>안드로이드(크롬):</strong> 오른쪽 위 ⋮ → '홈 화면에 추가' 또는 '앱 설치'
          </li>
        </ul>
        <p className="mt-2 text-sm">데이터는 이 기기의 브라우저에만 저장돼요. 주기적으로 백업해 주세요.</p>
      </Card>
    </>
  )
}
