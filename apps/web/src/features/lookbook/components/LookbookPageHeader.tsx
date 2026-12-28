import { CollectionSearchButton } from '../../../components/CollectionSearchButton'
import type { ReactNode } from 'react'
import { CollectionAddButton } from '../../../components/CollectionAddButton'
import './LookbookArchive.css'

interface LookbookPageHeaderProps {
  isSearchOpen: boolean
  onToggleSearch: () => void
  onCreate: () => void
  filterControl: ReactNode
  countLabel: string
}

/** 목록 개수와 검색·필터·추가 동작을 한 행으로 유지하고 화면 제목은 접근성 이름으로 제공한다. */
export function LookbookPageHeader({ isSearchOpen, onToggleSearch, onCreate, filterControl, countLabel }: LookbookPageHeaderProps) {
  return (
    <header className="lookbook-archive-toolbar">
      <h1 className="sr-only">내 코디북</h1>
      <span aria-live="polite" className="lookbook-archive-count">{countLabel}</span>
      <div className="lookbook-archive-actions">
        <div className="catalog-search-tools">
          <CollectionSearchButton label="코디 검색" isOpen={isSearchOpen} onToggle={onToggleSearch} />
          {filterControl}
        </div>
        <CollectionAddButton onClick={onCreate} label="새 코디 만들기" />
      </div>
    </header>
  )
}
