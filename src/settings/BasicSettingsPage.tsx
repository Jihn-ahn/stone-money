// 설정 > 기본 설정: 월급일·주말 보정, 최소 생활비, 남은 생활비 기본 처리 방식, 데이터 전체 삭제

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Field, MoneyInput, Notice, Select, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Account, Settings } from '../db/types'
import { entryAt } from '../lib/cycles'
import { todayKST } from '../lib/date'
import { formatWon } from '../lib/money'
import { checkMinLivingCost, RESET_PHRASE, resetPhraseOk } from '../lib/settings'
import { canReceiveLeftover } from '../ledger/closing'
import { PaydayChangeSheet } from '../payday/PaydaySheets'
import { resetAllData, saveClosingDefault, saveMinLivingCost } from './actions'

export default function BasicSettingsPage() {
  const today = todayKST()
  const data = useLiveQuery(async () => {
    const current = (await db.payCycles.orderBy('id').toArray()).filter((c) => c.id <= today).at(-1) ?? null
    const profile = await db.salaryProfile.get('me')
    const settings = await db.settings.get('app')
    const savings = (await db.accounts.orderBy('order').toArray()).filter(canReceiveLeftover)
    return {
      current,
      rule: profile?.history.at(-1) ?? null,
      netPay: profile && current ? entryAt(profile.history, current.id).netPay : 0,
      minLivingCost: profile?.minLivingCost ?? 0,
      closingDefault: settings?.closingDefault,
      savings,
    }
  }, [today])
  const [paydaySheet, setPaydaySheet] = useState(false)
  if (!data) return null
  const { current, rule, netPay, minLivingCost, closingDefault, savings } = data

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">기본 설정</h1>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">월급</h2>
        <Card className="flex flex-col gap-3">
          <div className="flex justify-between">
            <span className="text-stone-600">월 실수령액</span>
            <span className="font-medium">{formatWon(netPay)}</span>
          </div>
          <p className="text-sm text-stone-500">
            금액은{' '}
            <Link to="/settings/allocation" className="text-emerald-800 underline">
              분배 설정
            </Link>
            에서 통장별 금액과 함께 바꿔요.
          </p>
          {rule && (
            <>
              <div className="flex justify-between">
                <span className="text-stone-600">월급일</span>
                <span className="font-medium">매달 {rule.payday}일</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600">주말이면 직전 금요일</span>
                <span className="font-medium">{rule.weekendAdjust ? '켜짐' : '꺼짐'}</span>
              </div>
              <Button variant="secondary" disabled={!current} onClick={() => setPaydaySheet(true)}>
                월급일·주말 보정 바꾸기
              </Button>
            </>
          )}
        </Card>
      </section>

      <MinLivingCostCard key={minLivingCost} saved={minLivingCost} netPay={netPay} />
      <ClosingDefaultCard value={closingDefault} savings={savings} />
      <ResetCard />

      {paydaySheet && current && rule && (
        <PaydayChangeSheet cycle={{ start: current.id, end: current.endDate }} today={today} rule={rule} onClose={() => setPaydaySheet(false)} />
      )}
    </>
  )
}

function MinLivingCostCard({ saved, netPay }: { saved: number; netPay: number }) {
  const [value, setValue] = useState<number | null>(saved)
  const problem = checkMinLivingCost(value, netPay)
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">최소 생활비</h2>
      <Card className="flex flex-col gap-3">
        <Field label="한 달에 생활비로 꼭 남겨 둘 돈" hint="분배할 때 생활비 통장 금액이 이보다 적으면 알려 드려요.">
          <MoneyInput value={value} onChange={setValue} />
        </Field>
        {value !== saved && <Notice items={problem ? [problem] : []} />}
        <Button disabled={value === saved || !!problem} onClick={() => void saveMinLivingCost(value ?? 0)}>
          저장하기
        </Button>
      </Card>
    </section>
  )
}

function ClosingDefaultCard({ value, savings }: { value: Settings['closingDefault']; savings: Account[] }) {
  const mode = value === undefined ? 'ask' : value === 'carryOver' ? 'carryOver' : 'move'
  const toId = typeof value === 'object' ? value.toAccountId : null
  const options = [
    { key: 'ask', label: '매번 물어보기', rule: undefined },
    { key: 'carryOver', label: '다음 달로 넘기기', rule: 'carryOver' as const },
    { key: 'move', label: '저축형 통장으로 옮기기', rule: savings[0] ? { type: 'moveToSaving' as const, toAccountId: savings[0].id } : undefined },
  ]
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">남은 생활비 처리</h2>
      <Card className="flex flex-col gap-3">
        <p className="text-sm text-stone-500">월급날이 지나 주기를 마감할 때 생활비·자유 통장에 남은 돈을 어떻게 할지 정해 두면 다시 묻지 않아요.</p>
        <div className="flex flex-col gap-2">
          {options.map((o) => (
            <Button
              key={o.key}
              variant={mode === o.key ? 'primary' : 'secondary'} pressed={mode === o.key}
              disabled={o.key === 'move' && savings.length === 0}
              onClick={() => mode !== o.key && void saveClosingDefault(o.rule)}
            >
              {o.label}
            </Button>
          ))}
        </div>
        {savings.length === 0 && <p className="text-sm text-stone-500">옮길 수 있는 저축형 통장(적금·투자·비상금 등)이 없어요.</p>}
        {mode === 'move' && (
          <Field label="받을 통장">
            <Select
              value={savings.some((a) => a.id === toId) ? toId : null}
              placeholder="통장을 골라 주세요"
              options={savings.map((a) => ({ value: a.id, label: a.name }))}
              onChange={(id) => void saveClosingDefault({ type: 'moveToSaving', toAccountId: id })}
            />
          </Field>
        )}
      </Card>
    </section>
  )
}

function ResetCard() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [phrase, setPhrase] = useState('')
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">데이터</h2>
      <Notice tone="info" items={['데이터는 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 주기적으로 백업하세요.']} />
      {open ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-red-50 p-4">
          <p className="text-red-900">통장·분배·가계부 등 모든 기록이 지워지고 처음 설정 화면으로 돌아가요. 되돌릴 수 없어요.</p>
          <Field label={`계속하려면 '${RESET_PHRASE}'라고 적어 주세요`}>
            <TextInput value={phrase} onChange={setPhrase} placeholder={RESET_PHRASE} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false)
                setPhrase('')
              }}
            >
              그만두기
            </Button>
            <Button
              variant="danger"
              className="border border-red-300 bg-white"
              disabled={!resetPhraseOk(phrase)}
              onClick={() => void resetAllData().then(() => navigate('/onboarding/1', { replace: true }))}
            >
              모두 지우기
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="danger" onClick={() => setOpen(true)}>
          데이터 전체 삭제
        </Button>
      )}
    </section>
  )
}
