import { useState, type Ref } from 'react'
import { Check, X } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { CollectionFilterDrawer, CollectionFilterSort } from '../../../components/CollectionFilterDrawer'
import { SeasonFilter } from '../../../components/SeasonFilter'
import { getWardrobeBrandKey, getWardrobeBrandOptions } from '../../closet/utils/wardrobeBrands'
import { getRankedWardrobeTags } from '../../closet/utils/wardrobeTags'
import { temperatureRanges } from '../../wear-history/utils/temperatureHistory'
import type { useStudioWardrobeFilters } from '../hooks/useStudioWardrobeFilters'
import { getOutfitItemFilterOptions } from '../utils/outfitItemFilters'

type Filters = ReturnType<typeof useStudioWardrobeFilters>
const tabs = [
  ['temperatures', '착용 기온'], ['colors', '색상'], ['brands', '브랜드'], ['tags', '태그'], ['recent', '최근 착용'],
] as const

/** 빠른 선택에서는 전체 화면 상단에 숨겨진 조건도 보여준다. */
export function StudioChips({ chips }: { chips: Filters['chips'] }) {
  if (!chips.length) return null
  return <div role="group" aria-label="적용한 필터" className="studio-chips scrollbar-hidden">
    {chips.map(chip => <button type="button" key={chip.id} aria-label={chip.label + ' 필터 해제'} onClick={chip.remove}>
      <span className="truncate">{chip.label}</span><X size={13} aria-hidden="true" />
    </button>)}
  </div>
}

interface FilterProps {
  id: string
  panelRef: Ref<HTMLElement>
  items: WardrobeItem[]
  filters: Filters
  expanded: boolean
  close: () => void
}

/** 전체 옷장에는 이미 계절 탭이 있으므로 접힌 옷장에서만 필터 안에 계절을 표시한다. */
export function StudioWardrobeFilters({ id, panelRef, items, filters, expanded, close }: FilterProps) {
  const [tab, setTab] = useState<typeof tabs[number][0]>('temperatures')
  const [brandQuery, setBrandQuery] = useState('')
  const { values, change, recent, chips, visible, pending, failed } = filters
  const options: { value: string; label: string; hex?: string }[] =
    tab === 'temperatures' ? temperatureRanges.slice(1)
    : tab === 'recent' ? [...new Set([3, 7, 14, 30, recent.recentWearDays])].sort((a, b) => a - b)
      .map(days => ({ value: String(days), label: days + '일 제외' }))
    : tab === 'colors' ? getOutfitItemFilterOptions(items).colors.map(({ name, hex }) => ({ value: name, label: name, hex }))
    : tab === 'tags' ? getRankedWardrobeTags(items.flatMap(item => item.tags), Infinity).map(value => ({ value, label: '#' + value }))
    : [...getWardrobeBrandOptions(items.map(item => item.brandName ?? '')), ...(items.some(item => !item.brandName?.trim()) ? [''] : [])]
      .map(value => ({ value, label: value || '브랜드 미지정' }))
      .filter(option => getWardrobeBrandKey(option.label).includes(getWardrobeBrandKey(brandQuery)))
  const action = pending ? '착용 기록 확인 중' : failed ? '착용 기록을 불러오지 못했어요 · 닫기' : visible.length + '개 옷 보기'
  return <CollectionFilterDrawer panelId={id} panelRef={panelRef} title="옷장 필터" titleId={id + '-title'}
    isOpen onDismiss={close} actionLabel={action} footerContent={chips.length ? <StudioChips chips={chips} /> : undefined}>
    <div className="studio-facets">
      {!expanded && <SeasonFilter value={values.season} presentation="closet" onChange={season => change({ season })} />}
      <CollectionFilterSort order={values.order} onChange={order => change({ order })} onReset={() => filters.reset(false, !expanded)}
        canReset={Boolean(chips.length || values.order !== 'latest' || (!expanded && values.season))} />
      <div className="studio-facet-tabs scrollbar-hidden" role="group" aria-label="상세 조건">
        {tabs.map(([key, label]) => {
          const count = key === 'recent' ? Number(recent.hideRecentlyWorn) : values[key].length
          return <button key={key} type="button" aria-pressed={tab === key} aria-label={label} onClick={() => setTab(key)}>
            {label}{count > 0 && <span> {count}</span>}
          </button>
        })}
      </div>
      <div key={tab} className="min-h-0 overflow-y-auto overscroll-contain">
        {tab === 'temperatures' && <p>입은 날의 평균 기온으로 찾아요. 실측·입력값이 없으면 예보를 사용해요.</p>}
        {tab === 'recent' && <p>오늘부터 선택한 기간 안에 입은 옷을 숨겨요.</p>}
        {tab === 'brands' && <input type="search" aria-label="브랜드 검색" placeholder="브랜드 검색" value={brandQuery}
          onChange={event => setBrandQuery(event.target.value)} className="mb-2 min-h-10 w-full rounded-xl border border-line px-3" />}
        {!options.length && <p>조건에 맞는 항목이 없어요.</p>}
        <div className="studio-facet-options">
          {options.map(({ label, value, hex }) => {
            const active = tab === 'recent' ? recent.hideRecentlyWorn && recent.recentWearDays === Number(value) : values[tab].includes(value)
            return <button type="button" key={value} aria-pressed={active} onClick={() => {
              if (tab !== 'recent') return filters.toggle(tab, value)
              recent.setRecentWearDays(Number(value))
              recent.setHideRecentlyWorn(!active)
            }}>
              {hex && <i className="size-3 shrink-0 rounded-full border border-ink/10" style={{ background: hex }} />}
              <span className="truncate">{label}</span>{active && <Check size={14} aria-hidden="true" />}
            </button>
          })}
        </div>
      </div>
    </div>
  </CollectionFilterDrawer>
}
