// 온보딩 위저드 틀: 진행 표시, 이전/다음, 입력값 임시 저장

import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Button, Notice } from '../components/ui'
import { db, getSettings } from '../db/db'
import { todayKST } from '../lib/date'
import { checkStep1, checkStep2, checkStep3, checkStep4, checkStep5, emptyDraft, type OnboardingDraft } from './draft'
import { finishOnboarding } from './finish'
import Step1Salary from './Step1Salary'
import Step2Assets from './Step2Assets'
import Step3Fixed from './Step3Fixed'
import Step4Preset from './Step4Preset'
import Step5Allocation from './Step5Allocation'
import Step6Summary from './Step6Summary'

const STEP_TITLES = ['월급 정보', '지금 가진 돈', '고정비', '프리셋', '분배 설정', '요약 확인']
const LAST_STEP = STEP_TITLES.length

export type UpdateDraft = (fn: (d: OnboardingDraft) => OnboardingDraft) => void

export default function OnboardingPage() {
  const step = Number(useParams().step)
  const navigate = useNavigate()
  const [draft, setDraft] = useState<OnboardingDraft | null>(null)
  const [issues, setIssues] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const today = todayKST()

  useEffect(() => {
    // 예전에 저장한 임시본에 새로 생긴 칸이 없을 수 있어 기본값과 합친다
    void getSettings().then((s) => setDraft({ ...emptyDraft(), ...s.onboardingDraft }))
  }, [])

  // 입력할 때마다 임시 저장 → 중간에 앱을 닫아도 이어서 할 수 있다
  useEffect(() => {
    if (draft) void db.settings.update('app', { onboardingDraft: draft })
  }, [draft])

  useEffect(() => {
    setIssues([])
    window.scrollTo(0, 0)
  }, [step])

  if (!Number.isInteger(step) || step < 1 || step > LAST_STEP) return <Navigate to="/onboarding/1" replace />
  if (!draft) return null

  const update: UpdateDraft = (fn) => {
    setIssues([]) // 고치기 시작하면 안내 문구를 지운다
    setDraft((d) => (d ? fn(d) : d))
  }

  const goNext = async () => {
    const checks = [checkStep1(draft), checkStep2(draft), checkStep3(draft, today), checkStep4(draft, today), checkStep5(draft, today)]
    // 앞 단계 값을 나중에 고쳤을 수도 있어서 지금 단계까지 모두 다시 확인한다
    const found = checks.slice(0, step).flat()
    setIssues(found)
    if (found.length > 0) return
    if (step === LAST_STEP) {
      setSaving(true)
      try {
        await finishOnboarding(draft, today)
        navigate('/', { replace: true })
      } catch {
        setIssues(['저장하지 못했어요. 다시 한 번 눌러 주세요.'])
      } finally {
        setSaving(false)
      }
      return
    }
    await db.settings.update('app', { onboardingStep: step + 1 })
    navigate(`/onboarding/${step + 1}`)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="sticky top-0 z-10 bg-stone-100/95 px-4 pt-4 pb-3 backdrop-blur">
        <p className="text-sm text-stone-500">
          {step} / {LAST_STEP}
        </p>
        <h1 className="text-xl font-bold">{STEP_TITLES[step - 1]}</h1>
        <div className="mt-2 flex gap-1" aria-hidden>
          {STEP_TITLES.map((t, i) => (
            <span key={t} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-emerald-600' : 'bg-stone-300'}`} />
          ))}
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pb-4">
        {step === 1 && <Step1Salary draft={draft} update={update} today={today} />}
        {step === 2 && <Step2Assets draft={draft} update={update} />}
        {step === 3 && <Step3Fixed draft={draft} update={update} today={today} />}
        {step === 4 && <Step4Preset draft={draft} update={update} today={today} />}
        {step === 5 && <Step5Allocation draft={draft} update={update} today={today} />}
        {step === 6 && <Step6Summary draft={draft} today={today} />}
      </main>

      <footer className="sticky bottom-0 flex flex-col gap-2 bg-stone-100/95 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Notice items={issues} />
        <div className="flex gap-2">
          {step > 1 && (
            <Button variant="secondary" className="flex-1" onClick={() => navigate(`/onboarding/${step - 1}`)}>
              이전
            </Button>
          )}
          <Button className="flex-[2]" disabled={saving} onClick={() => void goNext()}>
            {step === LAST_STEP ? (saving ? '저장하는 중…' : '완료하고 시작하기') : '다음'}
          </Button>
        </div>
      </footer>
    </div>
  )
}
