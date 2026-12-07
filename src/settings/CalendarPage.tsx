// 설정 > 캘린더에 일정 넣기: 월급일(매달) + 선택한 고정비 납부일·연간 지출·적금 만기일을 .ics 파일로 내려받기, 기기별 등록 방법

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Notice, Toggle } from '../components/ui'
import { db } from '../db/db'
import { todayKST } from '../lib/date'
import { buildIcs } from '../lib/ics'
import { download } from './backup'

const GUIDES: { title: string; steps: string[] }[] = [
  { title: '아이폰', steps: ['[파일 내려받기]를 누르면 "캘린더에 추가할까요?" 창이 떠요.', '[모두 추가]를 누르면 끝이에요.', '창이 안 뜨면 파일 앱 → 다운로드 → 조각돈_캘린더.ics를 눌러 주세요.'] },
  {
    title: '안드로이드 · 구글 캘린더',
    steps: ['파일을 컴퓨터로 옮겨요(카카오톡 나에게 보내기 등).', '컴퓨터에서 calendar.google.com → 오른쪽 위 톱니바퀴 → 설정.', '왼쪽 [가져오기 및 내보내기] → [가져오기]에서 파일을 고르고 [가져오기].'],
  },
  { title: '삼성 캘린더', steps: ['내려받은 조각돈_캘린더.ics 파일을 내 파일 앱에서 눌러요.', '[캘린더]로 열고 저장할 캘린더를 고른 뒤 [저장].'] },
]

export default function CalendarPage() {
  const today = todayKST()
  const data = useLiveQuery(async () => {
    const profile = await db.salaryProfile.get('me')
    const expenses = await db.fixedExpenses.toArray()
    const maturities = (await db.accounts.toArray()).filter(
      (a) => a.status === 'active' && (a.subtype === 'installment' || a.subtype === 'deposit') && a.maturityDate && a.maturityDate >= today,
    )
    return { payday: profile?.history.at(-1)?.payday ?? null, expenses, maturities }
  }, [today])
  const [withFixed, setWithFixed] = useState(true)
  const [withAnnual, setWithAnnual] = useState(true)
  const [withMaturity, setWithMaturity] = useState(true)
  const [done, setDone] = useState(false)
  if (!data) return null
  const { payday, expenses, maturities } = data
  const fixed = expenses.flatMap((e) => (e.kind === 'monthly' && e.dueDay ? [{ id: e.id, name: e.name, dueDay: e.dueDay }] : []))
  const annual = expenses.flatMap((e) => (e.kind === 'annual' && e.dueMonth ? [{ id: e.id, name: e.name, dueMonth: e.dueMonth }] : []))

  const save = () => {
    if (payday === null) return
    const ics = buildIcs({
      today,
      now: new Date(),
      payday,
      fixed: withFixed ? fixed : [],
      annual: withAnnual ? annual : [],
      maturities: withMaturity ? maturities.map((a) => ({ id: a.id, name: a.name, date: a.maturityDate! })) : [],
    })
    download(new File([ics], '조각돈_캘린더.ics', { type: 'text/calendar' }))
    setDone(true)
  }

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">캘린더에 일정 넣기</h1>
      <p className="text-sm text-stone-600">앱을 닫아 둬도 휴대폰 캘린더가 알려 줘요. 일정마다 그날 오전 9시에 알림이 와요.</p>

      <Card className="flex flex-col gap-1">
        <p className="font-semibold">넣을 일정</p>
        <p className="flex min-h-11 items-center justify-between">
          <span>월급일 (매달 {payday === null ? '-' : payday >= 29 ? '말일' : `${payday}일`})</span>
          <span className="text-sm text-stone-500">항상 넣어요</span>
        </p>
        {fixed.length > 0 && <Toggle checked={withFixed} onChange={setWithFixed} label={`고정비 납부일 (${fixed.length}개, 매달)`} />}
        {annual.length > 0 && <Toggle checked={withAnnual} onChange={setWithAnnual} label={`연간 지출 납부월 (${annual.length}개, 매년)`} />}
        {maturities.length > 0 && <Toggle checked={withMaturity} onChange={setWithMaturity} label={`적금·예금 만기일 (${maturities.length}개, 한 번)`} />}
      </Card>

      <Notice
        tone="info"
        items={[
          '주말·공휴일에 월급일이 당겨지는 건 캘린더에서 반영되지 않아요.',
          '월급일이나 고정비를 바꾸면 캘린더에서 조각돈 일정을 지우고 새 파일을 다시 받아 주세요.',
        ]}
      />

      <Button className="w-full" disabled={payday === null} onClick={save}>
        파일 내려받기
      </Button>
      {done && <p className="text-sm text-emerald-800">파일을 내려받았어요. 아래 방법으로 캘린더에 넣어 주세요.</p>}

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">기기별 등록 방법</h2>
        {GUIDES.map((g) => (
          <Card key={g.title}>
            <p className="mb-1 font-semibold">{g.title}</p>
            <ol className="list-decimal pl-5 text-sm text-stone-700">
              {g.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </Card>
        ))}
      </section>
    </>
  )
}
