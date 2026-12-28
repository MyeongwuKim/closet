import { CollectionSearchButton } from '../../../components/CollectionSearchButton'
import type { ReactNode, Ref } from 'react'
import { CollectionAddButton } from '../../../components/CollectionAddButton'
import { ArrowDownUp } from 'lucide-react'
import type { DateSortOrder } from '../../../components/DateSortButton'

interface ClosetPageHeaderProps {
  analyzingCount: number
  isSearchOpen: boolean
  onToggleSearch: () => void
  onAddItem: () => void
  addButtonRef?: Ref<HTMLButtonElement>
  rediscoveryControl?: ReactNode
  filterControl?: ReactNode
  countLabel: string
  sortOrder: DateSortOrder
  onSortChange: (order: DateSortOrder) => void
}

/** 목록 개수 옆에서 필터 서랍을 열지 않고도 등록일 정렬을 바꿀 수 있다. */
export function ClosetPageHeader({
  analyzingCount,
  isSearchOpen,
  onToggleSearch,
  onAddItem,
  addButtonRef,
  rediscoveryControl,
  filterControl,
  countLabel,
  sortOrder,
  onSortChange,
}: ClosetPageHeaderProps) {
  const latest = sortOrder === 'latest'
  const orderLabel = latest ? '최신순' : '오래된순'
  const nextLabel = latest ? '오래된순' : '최신순'
  return (
    <header className="closet-results-toolbar">
      <h1 className="sr-only">내 옷장</h1>
      <div className="closet-results-context">
        <button
          type="button"
          className="flex min-h-11 shrink-0 flex-col items-start justify-center gap-0.5 rounded-lg text-xs sm:flex-row sm:items-center sm:gap-3"
          aria-label={`${countLabel}, ${orderLabel} 정렬 중, ${nextLabel}으로 변경`}
          onClick={() => onSortChange(latest ? 'oldest' : 'latest')}
        >
          <span className="closet-results-count" aria-live="polite">{countLabel}</span>
          <span className="inline-flex items-center gap-1 font-medium text-accent">
            <ArrowDownUp size={13} aria-hidden="true" />{orderLabel}
          </span>
        </button>
      </div>
      <div className="closet-results-actions">
        {rediscoveryControl}
        <div className="catalog-search-tools">
          <CollectionSearchButton label="옷장 검색" isOpen={isSearchOpen} onToggle={onToggleSearch} />
          {filterControl}
        </div>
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
