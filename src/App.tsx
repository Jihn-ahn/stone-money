import { useLiveQuery } from 'dexie-react-hooks'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { db } from './db/db'
import PinGate from './components/PinGate'
import HomePage from './home/HomePage'
import TabLayout from './layout/TabLayout'
import AccountDetailPage from './goals/AccountDetailPage'
import GoalsPage from './goals/GoalsPage'
import GoalFormPage from './goals/GoalFormPage'
import MaturePage from './goals/MaturePage'
import IncomeChangePage from './income/IncomeChangePage'
import IncomeNewPage from './income/IncomeNewPage'
import AccountsPage from './settings/AccountsPage'
import AllocationSettingsPage from './settings/AllocationSettingsPage'
import BackupPage from './settings/BackupPage'
import CalendarPage from './settings/CalendarPage'
import PinSettingsPage from './settings/PinSettingsPage'
import BasicSettingsPage from './settings/BasicSettingsPage'
import CategoriesPage from './settings/CategoriesPage'
import FixedSettingsPage from './settings/FixedSettingsPage'
import SettingsPage from './settings/SettingsPage'
import ExpenseFormPage from './ledger/ExpenseFormPage'
import LedgerPage from './ledger/LedgerPage'
import OnboardingPage from './onboarding/OnboardingPage'
import PaydayPage from './payday/PaydayPage'
import SalaryChangePage from './payday/SalaryChangePage'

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

export default function App() {
  return (
    <HashRouter>
      <PinGate>
        <Gate>
          <Routes>
            <Route path="/onboarding/:step" element={<OnboardingPage />} />
            <Route element={<TabLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/payday" element={<PaydayPage />} />
              <Route path="/payday/salary" element={<SalaryChangePage />} />
              <Route path="/income/new" element={<IncomeNewPage />} />
              <Route path="/income/change" element={<IncomeChangePage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/ledger/new" element={<ExpenseFormPage />} />
              <Route path="/ledger/:id" element={<ExpenseFormPage />} />
              <Route path="/goals" element={<GoalsPage />} />
              <Route path="/goals/new" element={<GoalFormPage />} />
              <Route path="/goals/:goalId" element={<GoalFormPage />} />
              <Route path="/accounts/:id" element={<AccountDetailPage />} />
              <Route path="/accounts/:id/mature" element={<MaturePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/allocation" element={<AllocationSettingsPage />} />
              <Route path="/settings/accounts" element={<AccountsPage />} />
              <Route path="/settings/fixed" element={<FixedSettingsPage />} />
              <Route path="/settings/categories" element={<CategoriesPage />} />
              <Route path="/settings/basic" element={<BasicSettingsPage />} />
              <Route path="/settings/backup" element={<BackupPage />} />
              <Route path="/settings/calendar" element={<CalendarPage />} />
              <Route path="/settings/pin" element={<PinSettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Gate>
      </PinGate>
    </HashRouter>
  )
}
