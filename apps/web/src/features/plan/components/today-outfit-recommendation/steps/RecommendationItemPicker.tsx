import type { WardrobeItem } from '@closet/types'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { ClosetItemVisual } from '../../../../closet/components/ClosetItemVisual'
import { closetCategoryLabels } from '../../../../closet/constants'
import { matchRequest } from '../matchRequest'

interface PickerProps {
  items: WardrobeItem[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  onBack: () => void
  onPickItem: (item: WardrobeItem) => void
}

function searchItems(items: WardrobeItem[], search: string) {
  const query = search.trim().toLowerCase().replace(/\s+/g, '')
  if (!query) return items
  const matches = new Set(matchRequest(query, items))
  return items.filter(item => matches.has(item) || [
    item.name, item.brandName, item.colorName, item.colorDetailName, item.subcategory,
    item.category && closetCategoryLabels[item.category],
  ].some(label => label?.toLowerCase().replace(/\s+/g, '').includes(query)))
}

/** 검색과 선택은 이미 불러온 내 옷장에서만 진행하고 선택한 옷은 추천 확인 단계로 넘긴다. */
export function RecommendationItemPicker({ items, loading, failed, onRetry, onBack, onPickItem }: PickerProps) {
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const results = searchItems(items, search)

  // 화면을 열자마자 키보드가 목록을 덮지 않도록 첫 포커스는 뒤로가기에 둔다.
  useLayoutEffect(() => { back.current?.focus({ preventScroll: true }) }, [])

  return (
    <section className="flex h-full min-h-0 flex-col gap-2 pb-[env(safe-area-inset-bottom)]"
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
        event.preventDefault()
        onBack()
      }}>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" ref={back} aria-label="뒤로가기" onClick={onBack} className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-canvas">
          <ChevronLeft size={20} />
        </button>
        <h3 className="font-bold">어떤 옷을 입을까요?</h3>
      </div>
      <div className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-canvas pl-3 focus-within:border-accent">
        <Search aria-hidden size={18} className="shrink-0 text-muted" />
        <input type="search" aria-label="내 옷 검색" autoComplete="off" ref={input} value={search}
          onChange={event => setSearch(event.target.value)} placeholder="이름, 종류, 색으로 검색"
          className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden" />
        {search && <button type="button" aria-label="검색어 지우기" className="grid size-11 place-items-center text-muted"
          onClick={() => { setSearch(''); input.current?.focus() }}><X size={17} /></button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {failed ? <button type="button" onClick={onRetry} className="min-h-11 text-sm font-semibold text-accent">옷장 다시 불러오기</button>
          : loading || !results.length ? <p className="py-8 text-center text-sm text-muted" role="status">
            {loading ? '옷장을 불러오고 있어요.' : items.length ? '검색한 옷이 없어요. 다른 이름이나 색을 입력해 보세요.' : '추천에 쓸 수 있는 옷이 없어요.'}
          </p> : <ul aria-label="내 옷" className="divide-y divide-line">
            {results.map(item => {
              const detail = [item.brandName, item.colorName, item.subcategory].filter(Boolean).join(' · ')
              return <li key={item.id}>
                <button type="button" onClick={() => onPickItem(item)} aria-label={item.name}
                  aria-description={detail}
                  className="flex w-full items-center gap-3 rounded-xl py-2 text-left hover:bg-canvas focus-visible:outline-offset-[-2px]">
                  <span aria-hidden className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas">
                    <ClosetItemVisual item={item} compact />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-semibold break-keep wrap-anywhere">{item.name}</span>
                    <span className="mt-1 block truncate text-xs text-muted">{detail}</span>
                  </span>
                  <ChevronRight aria-hidden size={16} className="mr-1 shrink-0 text-muted" />
                </button>
              </li>
            })}
          </ul>}
      </div>
    </section>
  )
}
