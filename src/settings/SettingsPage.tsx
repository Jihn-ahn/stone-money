// 설정 첫 화면: 메뉴 목록. 백업·복원은 맨 아래 (사용자 요청 순서)

import { Link } from 'react-router'

const MENU: { to: string | null; title: string; desc: string }[] = [
  { to: '/settings/allocation', title: '분배 설정', desc: '월 실수령액과 통장별 금액' },
  { to: '/settings/accounts', title: '통장 관리', desc: '통장 추가·이름 바꾸기·삭제·순서' },
  { to: '/settings/fixed', title: '고정비·연간 지출 관리', desc: '매달 고정비·연간 지출 항목 추가·수정·삭제' },
  { to: '/settings/categories', title: '지출 카테고리 관리', desc: '카테고리 추가·이름 바꾸기·삭제·순서' },
  { to: '/settings/basic', title: '기본 설정', desc: '월급일, 최소 생활비, 남은 생활비 처리 방식, 데이터 삭제' },
  { to: '/settings/pin', title: 'PIN 잠금', desc: '앱을 열 때 숫자 4~6자리 확인, 자동 잠금 시간' },
  { to: '/settings/calendar', title: '캘린더에 일정 넣기', desc: '월급일·납부일·만기일을 휴대폰 캘린더에 (.ics 파일)' },
  { to: '/settings/backup', title: '백업·복원', desc: '데이터를 파일로 저장하고 되돌리기' },
]

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">설정</h1>
      <ul className="flex flex-col gap-2">
        {MENU.map((m) => (
          <li key={m.title}>
            {m.to ? (
              <Link to={m.to} className="flex min-h-16 items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm hover:bg-stone-50">
                <span className="flex flex-col">
                  <span className="font-semibold">{m.title}</span>
                  <span className="text-sm text-stone-500">{m.desc}</span>
                </span>
                <span aria-hidden className="text-stone-400">
                  ›
                </span>
              </Link>
            ) : (
              <div className="flex min-h-16 flex-col justify-center rounded-2xl bg-white/60 px-4 py-3 text-stone-400">
                <span className="font-semibold">{m.title}</span>
                <span className="text-sm">{m.desc}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
