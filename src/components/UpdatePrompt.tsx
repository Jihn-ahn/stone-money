// 새 버전이 배포되면 "새 버전이 있어요, 새로고침" 안내 (SPEC: PWA)

import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './ui'

export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-40 mx-auto flex max-w-md items-center justify-between gap-2 bg-emerald-800 px-4 py-2 text-white">
      <span>새 버전이 있어요.</span>
      <span className="flex gap-1">
        <Button variant="ghost" className="text-white hover:bg-emerald-700" onClick={() => setNeedRefresh(false)}>
          나중에
        </Button>
        <Button variant="secondary" onClick={() => void updateServiceWorker(true)}>
          새로고침
        </Button>
      </span>
    </div>
  )
}
