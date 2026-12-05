// 하단 탭 틀: [홈] [월급날] [가계부] [목표·통장] [설정]

import { useEffect } from 'react'
import { NavLink, Outlet } from 'react-router'
import { todayKST } from '../lib/date'
import { autoCloseCycles } from '../ledger/closing'
import { ensureCycles } from '../payday/actions'

const TABS = [
  { to: '/', label: '홈', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/payday', label: '월급날', icon: 'M3 7h18v12H3zM3 11h18M7 15h3' },
  { to: '/ledger', label: '가계부', icon: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4' },
  { to: '/goals', label: '목표·통장', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
  { to: '/settings', label: '설정', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2' },
]

export default function TabLayout() {
  useEffect(() => {
    const today = todayKST()
    void ensureCycles(today).then(() => autoCloseCycles(today))
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-24">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-semibold text-emerald-700' : 'text-stone-500'}`
                }
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden>
                  <path d={t.icon} />
                </svg>
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

/** 아직 만들지 않은 탭 */
export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="rounded-2xl bg-white p-4 text-stone-600">이 화면은 다음 단계에서 만들어요.</p>
    </>
  )
}
