import { CollectionSearchButton } from '../../../components/CollectionSearchButton'
import type { ReactNode, Ref } from 'react'
import { CollectionAddButton } from '../../../components/CollectionAddButton'

interface ClosetPageHeaderProps {
  analyzingCount: number
  isSearchOpen: boolean
  onToggleSearch: () => void
  onAddItem: () => void
  addButtonRef?: Ref<HTMLButtonElement>
  rediscoveryControl?: ReactNode
  filterControl?: ReactNode
  countLabel: string
  subcategoryControl?: ReactNode
}

/** 페이지 제목은 접근성 이름으로 유지하고 목록 개수·재발견·필터·검색·추가를 한 도구 행에 묶는다. 분석 중에는 추가 동작을 실행하지 않는다. */
export function ClosetPageHeader({
  analyzingCount,
  isSearchOpen,
  onToggleSearch,
  onAddItem,
  addButtonRef,
  rediscoveryControl,
  filterControl,
  countLabel,
  subcategoryControl,
}: ClosetPageHeaderProps) {
  return (
    <header className="closet-results-toolbar">
      <h1 className="sr-only">내 옷장</h1>
      <div className="closet-results-context">
        <span className="closet-results-count" aria-live="polite">{countLabel}</span>
        {subcategoryControl}
      </div>
      <div className="closet-results-actions">
        {rediscoveryControl}
        <CollectionSearchButton label="옷장 검색" isOpen={isSearchOpen} onToggle={onToggleSearch} />
        {filterControl}
        <CollectionAddButton
          buttonRef={addButtonRef}
          onClick={onAddItem}
          isLoading={analyzingCount > 0}
          label={
            analyzingCount > 0 ? 'AI가 옷을 분석하는 중' : '옷장에 옷 추가'
          }
          title={analyzingCount > 0 ? '옷 분석 중' : '옷 추가'}
        />
      </div>
    </header>
  )
}
