import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { seasonLabels } from '../../../constants/seasons'
import { temperatureRanges } from '../../wear-history/utils/temperatureHistory'
import type { OutfitColorFilter } from '../components/OutfitItemBrowser'
import { clearStudioFilters, studioCandidates, type StudioFilters } from '../utils/studioWardrobeFilters'
import { filterOutfitItems } from '../utils/outfitItemFilters'
import { useOutfitRecentWearFilter } from './useOutfitRecentWearFilter'
import { useStudioWearTemperatures } from './useStudioWearTemperatures'

type Multiple = 'colors' | 'brands' | 'tags' | 'temperatures'

/** 접힌 옷장과 전체 화면이 같은 조건을 쓴다. 추천 색상을 보는 동안에는 수동 색상을 잠시 대체한다. */
export function useStudioWardrobeFilters(items: WardrobeItem[], color?: OutfitColorFilter | null, onClearColor?: () => void) {
  const [filters, setFilters] = useState(clearStudioFilters)
  const recent = useOutfitRecentWearFilter()
  const needsHistory = filters.temperatures.length > 0
  const history = useStudioWearTemperatures(needsHistory)
  const candidates = studioCandidates(items, filters, history.data, recent.hideRecentlyWorn
    ? { today: recent.today, intervalDays: recent.recentWearDays }
    : undefined)
  const visible = color
    ? filterOutfitItems(candidates, { query: '', season: null, color: color.name, includeColorAliases: color.source === 'recommendation' })
    : filters.colors.length ? candidates.filter(item => filters.colors.includes(item.colorName.trim())) : candidates

  const change = (next: Partial<StudioFilters>) => setFilters(current => ({ ...current, ...next }))
  const values = { ...filters, colors: color ? [color.name] : filters.colors }
  const toggle = (kind: Multiple, value: string) => {
    const selected = values[kind]
    if (kind === 'colors' && color) onClearColor?.()
    change({ [kind]: selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value] })
  }
  const chips = (['temperatures', 'colors', 'brands', 'tags'] as const).flatMap(kind =>
    values[kind].map(value => ({
      id: kind + value,
      label: kind === 'temperatures' ? temperatureRanges.find(range => range.value === value)!.label
        : kind === 'tags' ? '#' + value : value || '브랜드 미지정',
      remove: () => toggle(kind, value),
    })),
  )
  if (recent.hideRecentlyWorn) chips.push({
    id: 'recent', label: '최근 ' + recent.recentWearDays + '일 제외', remove: () => recent.setHideRecentlyWorn(false),
  })
  const compactChips = [...chips]
  if (values.season) compactChips.unshift({ id: 'season', label: seasonLabels[values.season], remove: () => change({ season: null }) })
  if (values.subcategory !== 'all') compactChips.unshift({ id: 'subcategory', label: values.subcategory, remove: () => change({ subcategory: 'all' }) })
  if (values.query) compactChips.unshift({ id: 'query', label: values.query, remove: () => change({ query: '' }) })

  // 필터 안의 조건만 초기화한다. 계절이 옷장 상단에 표시되는 전체 화면에서는 계절을 유지한다.
  function reset(all: boolean, resetSeason = false) {
    recent.setHideRecentlyWorn(false)
    if (color) onClearColor?.()
    const { season, query, subcategory } = filters
    setFilters(all ? clearStudioFilters : { ...clearStudioFilters, season: resetSeason ? null : season, query, subcategory })
  }

  return {
    candidates, visible, values, change, toggle, reset, compactChips, chips, recent,
    pending: needsHistory && history.isPending,
    failed: needsHistory && history.isError,
    retry: () => void history.refetch(),
  }
}
