// 월급일 변경 / 이번만 다음 월급일 조정 창

import { useState } from 'react'
import { Button, DateInput, Field, IntInput, Notice, Sheet, Toggle } from '../components/ui'
import { addDays, parseDate, type DateStr } from '../lib/date'
import { previewPaydayChange, type Cycle, type PaydayRule } from '../lib/payCycle'
import { adjustNextPayday, changePayday } from './actions'

const short = (s: DateStr) => {
  const { month, day } = parseDate(s)
  return `${month}월 ${day}일`
}

export function PaydayChangeSheet({ cycle, today, rule, onClose }: { cycle: Cycle; today: DateStr; rule: PaydayRule; onClose: () => void }) {
  const [payday, setPayday] = useState<number | null>(rule.payday)
  const [weekendAdjust, setWeekendAdjust] = useState(rule.weekendAdjust)
  const valid = payday !== null && payday >= 1 && payday <= 31
  const same = payday === rule.payday && weekendAdjust === rule.weekendAdjust
  const preview = valid ? previewPaydayChange(cycle, today, { payday, weekendAdjust }) : null

  return (
    <Sheet title="월급일 변경" onClose={onClose}>
      <Field label="새 월급일" hint="29~31일은 그날이 없는 달에는 말일로 계산해요.">
        <IntInput value={payday} onChange={setPayday} suffix="일" />
      </Field>
      <Toggle label="주말이면 직전 금요일에 받아요" checked={weekendAdjust} onChange={setWeekendAdjust} />
      {!valid && <Notice items={['1일부터 31일 사이로 입력해 주세요.']} />}
      {preview && !same && (
        <Notice
          tone="info"
          items={[
            `다음 월급날은 ${short(preview.nextStart)}이에요.`,
            preview.deltaDays === 0
              ? `이번 주기는 ${preview.newLength}일 그대로예요.`
              : `이번 주기가 ${preview.oldLength}일에서 ${preview.newLength}일로 ${preview.deltaDays < 0 ? '짧아져요' : '길어져요'}.`,
          ]}
        />
      )}
      <Button
        disabled={!valid || same}
        onClick={() => {
          if (!valid) return
          void changePayday(cycle.start, today, { payday, weekendAdjust }).then(onClose)
        }}
      >
        바꾸기
      </Button>
    </Sheet>
  )
}

export function NextPaydaySheet({ cycle, today, onClose }: { cycle: Cycle; today: DateStr; onClose: () => void }) {
  const [date, setDate] = useState<DateStr>(() => addDays(cycle.end, 1))
  const min = today > cycle.start ? today : cycle.start
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date > min

  return (
    <Sheet title="다음 월급일 조정 (이번만)" onClose={onClose}>
      <p className="text-sm text-stone-600">공휴일 등으로 이번만 월급이 다른 날 들어올 때 써요. 그다음 달부터는 원래 월급일로 돌아가요.</p>
      <Field label="이번에 월급 받는 날">
        <DateInput value={date} onChange={setDate} />
      </Field>
      {!valid && <Notice items={[`${short(min)} 이후 날짜를 골라 주세요.`]} />}
      <Button disabled={!valid} onClick={() => void adjustNextPayday(cycle.start, date, today).then(onClose)}>
        조정하기
      </Button>
    </Sheet>
  )
}
