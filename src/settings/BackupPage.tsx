// 설정 > 백업·복원: 저장소 보호 상태, 백업 파일 내보내기, 백업 파일로 복원(전체 교체)

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Card, Notice } from '../components/ui'
import { db, requestPersistentStorage } from '../db/db'
import { backupSummary, parseBackup, type BackupFile } from '../lib/backup'
import { exportBackup, restoreBackup } from './backup'

const when = (iso: string) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' })

export default function BackupPage() {
  const navigate = useNavigate()
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null)
  const [busy, setBusy] = useState(false)
  const [exported, setExported] = useState(false)
  const [picked, setPicked] = useState<BackupFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (settings === undefined) return null

  const pick = async (file: File | undefined) => {
    setError(null)
    setPicked(null)
    if (!file) return
    const r = parseBackup(await file.text())
    if (r.ok) setPicked(r.backup)
    else setError(r.error)
  }
  const summary = picked && backupSummary(picked)

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">백업·복원</h1>
      <Notice tone="info" items={['데이터는 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 주기적으로 백업하세요.']} />

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">저장소 보호</h2>
        <Card className="flex flex-col gap-2">
          {settings?.persistGranted ? (
            <p>브라우저가 이 앱의 데이터를 함부로 지우지 않기로 했어요.</p>
          ) : (
            <>
              <p>브라우저가 아직 보호를 허락하지 않았어요. 저장 공간이 부족하면 데이터가 지워질 수 있어요.</p>
              <p className="text-sm text-stone-500">홈 화면에 추가해서 쓰면 허락받기 쉬워요. 그래도 백업은 꼭 해 두세요.</p>
              <Button variant="secondary" onClick={() => void requestPersistentStorage()}>
                다시 요청하기
              </Button>
            </>
          )}
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">백업하기</h2>
        <Card className="flex flex-col gap-3">
          <p className="text-sm text-stone-500">
            모든 기록을 파일 하나로 저장해요. 휴대폰에서는 구글 드라이브나 카카오톡 &apos;나와의 채팅&apos; 등에 바로 보낼 수 있어요.
          </p>
          <p>마지막 백업: {settings?.lastBackupAt ? when(settings.lastBackupAt) : '아직 없어요'}</p>
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void exportBackup()
                .then(setExported)
                .finally(() => setBusy(false))
            }}
          >
            지금 백업하기
          </Button>
          {exported && <Notice tone="info" items={['백업 파일을 만들었어요. 저장한 곳을 기억해 두세요.']} />}
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">복원하기</h2>
        <Card className="flex flex-col gap-3">
          <p className="text-sm text-stone-500">백업 파일로 되돌려요. 지금 데이터는 모두 백업 파일 내용으로 바뀌어요.</p>
          <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white px-4 font-medium hover:bg-stone-50">
            백업 파일 고르기
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                void pick(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {error && <Notice items={[error]} />}
          {picked && summary && (
            <div className="flex flex-col gap-3 rounded-xl bg-amber-50 p-3">
              <ul className="flex flex-col gap-1">
                <li>백업한 때: {when(summary.exportedAt)}</li>
                <li>통장 {summary.accounts}개</li>
                <li>목표 {summary.goals}개</li>
                <li>지출 기록 {summary.transactions}건</li>
              </ul>
              <p className="text-amber-900">이 백업으로 바꿀까요? 바꾸기 전에 지금 데이터를 파일로 한 번 더 내려받아 둘게요.</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setPicked(null)}>
                  그만두기
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => {
                    setBusy(true)
                    restoreBackup(picked)
                      .then(() => navigate('/', { replace: true }))
                      .catch(() => setError('복원하지 못했어요. 지금 데이터는 그대로예요.'))
                      .finally(() => setBusy(false))
                  }}
                >
                  복원하기
                </Button>
              </div>
            </div>
          )}
        </Card>
      </section>
    </>
  )
}
