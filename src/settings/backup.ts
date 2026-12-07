// 백업 내보내기(공유 시트 또는 내려받기)와 복원(전체 교체)

import type { Table } from 'dexie'
import { db, getSettings } from '../db/db'
import { backupFileName, makeBackup, TABLE_NAMES, type BackupData, type BackupFile } from '../lib/backup'
import { todayKST } from '../lib/date'

const table = (name: string) => db.table(name) as Table<Record<string, unknown>>

async function currentBackup(): Promise<BackupFile> {
  const data = {} as BackupData
  for (const name of TABLE_NAMES) data[name] = await table(name).toArray()
  return makeBackup(data, new Date().toISOString())
}

function toFile(b: BackupFile): File {
  return new File([JSON.stringify(b, null, 2)], backupFileName(todayKST()), { type: 'application/json' })
}

export function download(file: File): void {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 지금 데이터를 백업한다. 휴대폰은 공유 시트(구글 드라이브·카카오톡 등), 못 쓰면 파일 내려받기.
 * 공유를 취소하면 false (마지막 백업일을 바꾸지 않는다).
 */
export async function exportBackup(): Promise<boolean> {
  const file = toFile(await currentBackup())
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false
      download(file)
    }
  } else {
    download(file)
  }
  await getSettings()
  await db.settings.update('app', { lastBackupAt: new Date().toISOString() })
  return true
}

/**
 * 복원: 지금 데이터를 먼저 파일로 내려받아 두고, 한 트랜잭션으로 전부 바꾼다(실패하면 아무것도 안 바뀜).
 * 저장소 보호 결과와 PIN 잠금은 이 기기 값을 남긴다.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  download(toFile(await currentBackup()))
  await db.transaction('rw', db.tables, async () => {
    const here = await db.settings.get('app')
    // 이 기기 값(저장소 보호 결과, PIN 잠금)은 백업 파일 값으로 바꾸지 않는다
    const keep = {
      persistGranted: here?.persistGranted,
      pinHash: here?.pinHash,
      pinSalt: here?.pinSalt,
      pinIterations: here?.pinIterations,
      pinLength: here?.pinLength,
      pinFailCount: here?.pinFailCount,
      pinLockedUntil: here?.pinLockedUntil,
      autoLockMinutes: here?.autoLockMinutes,
    }
    for (const name of TABLE_NAMES) {
      await table(name).clear()
      await table(name).bulkAdd(backup.data[name])
    }
    await db.settings.update('app', keep)
  })
}
