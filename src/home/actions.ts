// 홈: 배너 닫기

import { db } from '../db/db'

/** 닫은 배너는 같은 일에 대해 다시 보여주지 않는다 (키에 날짜·주기가 들어 있어 새 일이 생기면 다시 나온다) */
export async function dismissBanner(key: string): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const s = await db.settings.get('app')
    if (!s || s.dismissedBanners.includes(key)) return
    await db.settings.update('app', { dismissedBanners: [...s.dismissedBanners, key] })
  })
}
