import type { Season } from '@closet/types'
import { Images, LayoutGrid } from 'lucide-react'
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
  gallerySelected: boolean
  onGalleryChange: (selected: boolean) => void
  galleryDisabled?: boolean
}

/** 코디북의 계절·스타일 조건과 검색을 유지하고, 목록과 화보의 콘텐츠 보기 방식을 같은 위치에서 전환한다. */
export function LookbookArchiveFilters({
  activeSeason, activeStyle, isSearchOpen, searchQuery, styleOptions,
  onSeasonChange, onStyleChange, onSearchChange, gallerySelected, onGalleryChange, galleryDisabled = false,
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
        <div className="lookbook-archive-view-switch" role="group" aria-label="코디북 보기 방식">
          <button type="button" aria-label="목록 보기" aria-pressed={!gallerySelected} onClick={() => onGalleryChange(false)}>
            <LayoutGrid size={15} strokeWidth={1.7} aria-hidden="true" /> 목록
          </button>
          <button type="button" aria-label="화보 보기" aria-pressed={gallerySelected} disabled={galleryDisabled} onClick={() => onGalleryChange(true)}>
            <Images size={15} strokeWidth={1.7} aria-hidden="true" /> 화보
          </button>
        </div>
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
