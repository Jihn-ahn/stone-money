// 설정 > 지출 카테고리 관리: 추가, 이름 바꾸기, ▲▼ 순서, 삭제(지출은 '기타'로 옮김)

import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Field, Notice, Sheet, TextInput } from '../components/ui'
import { db } from '../db/db'
import type { Category } from '../db/types'
import { deleteCategory, moveCategory, saveCategory } from './actions'

function EditSheet({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const [name, setName] = useState(category?.name ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const count = useLiveQuery(async () => (category ? db.transactions.where('categoryId').equals(category.id).count() : 0), [category?.id])
  const done = (p: string | null) => (p ? setError(p) : onClose())

  return (
    <Sheet title={category ? '카테고리 수정' : '카테고리 추가'} onClose={onClose}>
      <Field label="이름">
        <TextInput value={name} onChange={setName} placeholder="예: 반려동물" />
      </Field>
      <Notice items={error ? [error] : []} />
      <Button disabled={!name.trim()} onClick={() => void saveCategory(name, category?.id).then(done)}>
        저장하기
      </Button>
      {category?.isFallback && <p className="text-sm text-stone-500">'{category.name}' 카테고리는 지운 카테고리의 지출이 옮겨 가는 곳이라 지울 수 없어요.</p>}
      {category &&
        !category.isFallback &&
        (confirmDelete ? (
          <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3">
            <p className="text-red-900">
              {category.name}을 지울까요?{count ? ` 이 카테고리의 지출 ${count}건은 '기타'로 옮겨져요.` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                그대로 두기
              </Button>
              <Button variant="danger" className="border border-red-300 bg-white" onClick={() => void deleteCategory(category.id).then(done)}>
                지우기
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            이 카테고리 지우기
          </Button>
        ))}
    </Sheet>
  )
}

export default function CategoriesPage() {
  const [sheet, setSheet] = useState<{ category: Category | null } | null>(null)
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray())
  if (!categories) return null

  return (
    <>
      <Link to="/settings" className="text-emerald-800">
        ← 설정
      </Link>
      <h1 className="text-2xl font-bold">지출 카테고리 관리</h1>
      <p className="text-sm text-stone-500">카테고리를 누르면 이름을 바꾸거나 지울 수 있어요. ▲▼로 순서를 바꿔요(지출 입력 화면에 이 순서로 보여요).</p>

      <Card>
        <ul className="divide-y divide-stone-100">
          {categories.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2 py-1">
              <button type="button" className="min-h-12 flex-1 text-left font-medium" onClick={() => setSheet({ category: c })}>
                {c.name}
              </button>
              <Button variant="ghost" className="w-11 px-0" disabled={i === 0} onClick={() => void moveCategory(c.id, -1)}>
                <span aria-hidden>▲</span>
                <span className="sr-only">{`${c.name} 위로`}</span>
              </Button>
              <Button variant="ghost" className="w-11 px-0" disabled={i === categories.length - 1} onClick={() => void moveCategory(c.id, 1)}>
                <span aria-hidden>▼</span>
                <span className="sr-only">{`${c.name} 아래로`}</span>
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      <Button variant="secondary" onClick={() => setSheet({ category: null })}>
        + 카테고리 추가
      </Button>

      {sheet && <EditSheet key={sheet.category?.id ?? 'new'} category={sheet.category} onClose={() => setSheet(null)} />}
    </>
  )
}
