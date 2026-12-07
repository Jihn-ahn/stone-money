import { Button, Card, Field, IntInput, MoneyInput, Select, TextInput, Toggle } from '../components/ui'
import type { DateStr } from '../lib/date'
import { formatWon, toKoreanUnit } from '../lib/money'
import { draftAnnualAccruals, draftFixedTotal, type OnboardingDraft } from './draft'
import type { UpdateDraft } from './OnboardingPage'

const QUICK_MONTHLY = ['주거비', '통신비', '구독료', '보험', '교통비']
const QUICK_ANNUAL = ['자동차보험', '명절', '경조사 예비비']
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}월` }))

export default function Step3Fixed({ draft, update, today }: { draft: OnboardingDraft; update: UpdateDraft; today: DateStr }) {
  const accruals = draftAnnualAccruals(draft, today)
  const total = draftFixedTotal(draft, today)
  const monthlySum = draft.monthlyFixed.reduce((s, m) => s + (m.amount ?? 0), 0)
  const over = draft.netPay !== null && total > draft.netPay

  const addMonthly = (name = '') =>
    update((d) => ({ ...d, monthlyFixed: [...d.monthlyFixed, { id: crypto.randomUUID(), name, amount: null, dueDay: null }] }))
  const addAnnual = (name = '') =>
    update((d) => ({ ...d, annualFixed: [...d.annualFixed, { id: crypto.randomUUID(), name, amount: null, dueMonth: null }] }))

  return (
    <>
      <p className="text-stone-600">매달 꼭 나가는 돈을 적어 주세요. 고정비 통장에 이만큼을 먼저 떼어 둬요.</p>

      <Card>
        <Toggle
          label="자세한 항목은 나중에 입력할래요"
          checked={draft.fixedMode === 'lumpSum'}
          onChange={(v) => update((d) => ({ ...d, fixedMode: v ? 'lumpSum' : 'detail' }))}
        />
        {draft.fixedMode === 'lumpSum' && (
          <div className="mt-3">
            <Field label="한 달 고정비 합계" hint="항목은 나중에 설정에서 나눠 적을 수 있어요.">
              <MoneyInput value={draft.lumpSum} onChange={(v) => update((d) => ({ ...d, lumpSum: v }))} />
            </Field>
          </div>
        )}
      </Card>

      {draft.fixedMode === 'detail' && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">매달 고정비</h2>
            {draft.monthlyFixed.map((m) => (
              <Card key={m.id} className="flex flex-col gap-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Field label="항목명">
                      <TextInput
                        value={m.name}
                        onChange={(v) => update((d) => ({ ...d, monthlyFixed: d.monthlyFixed.map((x) => (x.id === m.id ? { ...x, name: v } : x)) }))}
                      />
                    </Field>
                  </div>
                  <Button variant="danger" onClick={() => update((d) => ({ ...d, monthlyFixed: d.monthlyFixed.filter((x) => x.id !== m.id) }))}>
                    삭제
                  </Button>
                </div>
                <div className="grid grid-cols-[2fr_1fr] gap-2">
                  <Field label="금액">
                    <MoneyInput
                      value={m.amount}
                      onChange={(v) => update((d) => ({ ...d, monthlyFixed: d.monthlyFixed.map((x) => (x.id === m.id ? { ...x, amount: v } : x)) }))}
                    />
                  </Field>
                  <Field label="납부일">
                    <IntInput
                      value={m.dueDay}
                      suffix="일"
                      onChange={(v) =>
                        update((d) => ({
                          ...d,
                          monthlyFixed: d.monthlyFixed.map((x) => (x.id === m.id ? { ...x, dueDay: v === null ? null : Math.min(31, Math.max(1, v)) } : x)),
                        }))
                      }
                    />
                  </Field>
                </div>
              </Card>
            ))}
            <div className="flex flex-wrap gap-2">
              {QUICK_MONTHLY.filter((q) => !draft.monthlyFixed.some((m) => m.name === q)).map((q) => (
                <Button key={q} variant="secondary" onClick={() => addMonthly(q)}>
                  + {q}
                </Button>
              ))}
              <Button variant="ghost" onClick={() => addMonthly()}>
                + 직접 추가
              </Button>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <Card>
              <Toggle label="1년에 한두 번 나가는 큰돈도 있어요" checked={draft.annualEnabled} onChange={(v) => update((d) => ({ ...d, annualEnabled: v }))} />
              <p className="text-sm text-stone-500">자동차보험, 명절처럼 가끔 나가는 돈을 매달 조금씩 미리 모아 둬요.</p>
            </Card>
            {draft.annualEnabled && (
              <>
                {draft.annualFixed.map((a, i) => (
                  <Card key={a.id} className="flex flex-col gap-3">
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Field label="항목명">
                          <TextInput
                            value={a.name}
                            onChange={(v) => update((d) => ({ ...d, annualFixed: d.annualFixed.map((x) => (x.id === a.id ? { ...x, name: v } : x)) }))}
                          />
                        </Field>
                      </div>
                      <Button variant="danger" onClick={() => update((d) => ({ ...d, annualFixed: d.annualFixed.filter((x) => x.id !== a.id) }))}>
                        삭제
                      </Button>
                    </div>
                    <div className="grid grid-cols-[2fr_1fr] gap-2">
                      <Field label="1년 금액">
                        <MoneyInput
                          value={a.amount}
                          onChange={(v) => update((d) => ({ ...d, annualFixed: d.annualFixed.map((x) => (x.id === a.id ? { ...x, amount: v } : x)) }))}
                        />
                      </Field>
                      <Field label="납부월">
                        <Select
                          value={a.dueMonth}
                          options={MONTH_OPTIONS}
                          onChange={(v) => update((d) => ({ ...d, annualFixed: d.annualFixed.map((x) => (x.id === a.id ? { ...x, dueMonth: v } : x)) }))}
                        />
                      </Field>
                    </div>
                    {accruals[i] > 0 && (
                      <p className="rounded-xl bg-stone-50 p-3 text-sm">
                        이번 달부터 매달 <strong>{formatWon(accruals[i])}</strong>씩 모으면 {a.dueMonth}월에 낼 수 있어요.
                      </p>
                    )}
                  </Card>
                ))}
                <div className="flex flex-wrap gap-2">
                  {QUICK_ANNUAL.filter((q) => !draft.annualFixed.some((a) => a.name === q)).map((q) => (
                    <Button key={q} variant="secondary" onClick={() => addAnnual(q)}>
                      + {q}
                    </Button>
                  ))}
                  <Button variant="ghost" onClick={() => addAnnual()}>
                    + 직접 추가
                  </Button>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <Card className={over ? 'bg-amber-50' : 'bg-emerald-50'}>
        {draft.fixedMode === 'detail' && (
          <dl className="mb-2 flex flex-col gap-1 text-sm">
            <div className="flex justify-between">
              <dt>매달 고정비</dt>
              <dd>{formatWon(monthlySum)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>연간 지출 적립</dt>
              <dd>{formatWon(total - monthlySum)}</dd>
            </div>
          </dl>
        )}
        <div className="flex items-baseline justify-between">
          <span className="font-semibold">고정비 합계</span>
          <span className="text-lg font-bold">{formatWon(total)}</span>
        </div>
        {draft.netPay !== null && (
          <p className="mt-1 text-sm text-stone-600">
            {over
              ? `월 실수령액보다 ${formatWon(total - draft.netPay)} 많아요.`
              : `월급에서 고정비를 빼면 ${toKoreanUnit(draft.netPay - total)}이 남아요.`}
          </p>
        )}
      </Card>
    </>
  )
}
