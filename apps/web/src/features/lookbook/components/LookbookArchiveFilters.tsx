import type { Season } from '@closet/types'
import { Images } from 'lucide-react'
import { CatalogSearchField } from '../../../components/CatalogSearchField'
import { OptionPickerField, type OptionPickerItem } from '../../../components/OptionPickerField'
import { SeasonFilter } from '../../../components/SeasonFilter'
import './LookbookArchive.css'

interface LookbookArchiveFiltersProps {
  activeSeason: Season | null
  activeStyle: string
  isSearchOpen: boolean
  searchQuery: string
  styleOptions: OptionPickerItem[]
  onSeasonChange: (season: Season | null) => void
  onStyleChange: (style: string) => void
  onSearchChange: (query: string) => void
  onOpenGallery?: () => void
  galleryDisabled?: boolean
}

/** 코디북의 계절·스타일 조건과 검색을 유지하고, 같은 결과를 화보로 열도록 별도 동작을 제공한다. */
export function LookbookArchiveFilters({
  activeSeason, activeStyle, isSearchOpen, searchQuery, styleOptions,
  onSeasonChange, onStyleChange, onSearchChange, onOpenGallery, galleryDisabled = false,
}: LookbookArchiveFiltersProps) {
  return (
    <div className="lookbook-archive-filters">
      <SeasonFilter presentation="closet" value={activeSeason} onChange={onSeasonChange} />
      <div className="lookbook-archive-facets">
        <div className="lookbook-archive-style" aria-label="코디 스타일 필터">
          <OptionPickerField
            label="스타일"
            value={activeStyle}
            options={[{ value: 'all', label: '전체' }, ...styleOptions.filter(option => option.value !== 'all')]}
            placeholder="전체"
            onChange={onStyleChange}
            compact
            showCompactLabel
          />
        </div>
        {onOpenGallery && <button
          className="lookbook-archive-gallery-button"
          type="button"
          onClick={onOpenGallery}
          disabled={galleryDisabled}
        >
          <Images size={17} strokeWidth={1.6} aria-hidden="true" />
          화보 보기
        </button>}
      </div>
      <CatalogSearchField
        isOpen={isSearchOpen}
        value={searchQuery}
        onChange={onSearchChange}
        label="코디 검색어"
        placeholder="코디 이름, 옷 이름, 색상으로 검색"
      />
    </div>
  )
}
