import { useLiveQuery } from 'dexie-react-hooks'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { db } from './db/db'
import OnboardingPage from './onboarding/OnboardingPage'

/** 온보딩을 끝내지 않았으면 온보딩으로 보낸다 */
function Gate({ children }: { children: React.ReactNode }) {
  // 읽기 전용으로 조회한다 (liveQuery 안에서는 저장할 수 없다). 설정 행이 아직 없으면 null.
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null)
  const location = useLocation()
  if (settings === undefined) return null // 불러오는 중
  const onboardingStep = settings?.onboardingStep ?? 1
  const inOnboarding = location.pathname.startsWith('/onboarding')
  if (onboardingStep !== 'done' && !inOnboarding) {
    return <Navigate to={`/onboarding/${onboardingStep}`} replace />
  }
  return children
}

function HomePlaceholder() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl font-bold">조각돈</h1>
      <p className="text-stone-600">홈 화면은 다음 단계에서 만들어요.</p>
    </main>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Gate>
        <Routes>
          <Route path="/onboarding/:step" element={<OnboardingPage />} />
          <Route path="/" element={<HomePlaceholder />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Gate>
    </HashRouter>
  )
}
