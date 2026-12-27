import type { Season, WardrobeItem } from '@closet/types'
import type { DateSortOrder } from '../../../components/DateSortButton'
import { getWardrobeBrandKey } from '../../closet/utils/wardrobeBrands'
import { wardrobeItemHasTag } from '../../closet/utils/wardrobeTags'
import { temperatureRanges } from '../../wear-history/utils/temperatureHistory'
import { filterOutfitItems } from './outfitItemFilters'

export interface StudioFilters {
  query: string
  season: Season | null
  subcategory: string
  order: DateSortOrder
  colors: string[]
  brands: string[]
  tags: string[]
  temperatures: string[]
}

export const clearStudioFilters: StudioFilters = {
  query: '', season: null, subcategory: 'all', order: 'latest',
  colors: [], brands: [], tags: [], temperatures: [],
}

export interface StudioWearGroup {
  records: { temperatureC: number | null }[]
  outfit: { items: { wardrobeItemId: string }[] }
}

/** 착용일별 표시 기온을 옷별 구간으로 모은다. 한 벌이 여러 구간에 속할 수 있으며 미기록은 어떤 날에도 기온이 없는 경우다. */
export function indexWearTemperatures(groups: StudioWearGroup[]) {
  const ranges = new Map<string, Set<string>>()
  for (const { records, outfit } of groups) {
    for (const { temperatureC } of records) {
      if (temperatureC == null) continue
      const match = temperatureRanges.find(({ value, input }) => value !== 'all' && value !== 'unknown' &&
        (input.minTemperatureC == null || temperatureC >= input.minTemperatureC) &&
        (input.maxTemperatureC == null || temperatureC < input.maxTemperatureC))
      if (!match) continue
      for (const { wardrobeItemId } of outfit.items) {
        const values = ranges.get(wardrobeItemId) ?? new Set<string>()
        values.add(match.value)
        ranges.set(wardrobeItemId, values)
      }
    }
  }
  return ranges
}

/** 색상 추천 개수와 실제 옷장이 같은 후보를 쓴다. 같은 종류의 옵션은 하나만 맞아도 되며 색상은 추천을 열 때 교체한다. */
export function studioCandidates(
  items: WardrobeItem[],
  { query, season, order, subcategory, brands, tags, temperatures }: StudioFilters,
  ranges?: Map<string, Set<string>>,
  recentWear?: { intervalDays: number; today: string },
) {
  const keys = brands.map(getWardrobeBrandKey)
  return filterOutfitItems(items, { query, season, recentWear, color: null }).filter((item) => {
    if (subcategory !== 'all' && item.subcategory?.trim() !== subcategory) return false
    if (keys.length && !keys.includes(getWardrobeBrandKey(item.brandName ?? ''))) return false
    if (tags.length && !tags.some(tag => wardrobeItemHasTag(item, tag))) return false
    if (!temperatures.length) return true
    if (!ranges) return false
    const values = ranges.get(item.id)
    return values ? temperatures.some(value => values.has(value)) : temperatures.includes('unknown')
  }).sort((a, b) => (order === 'latest' ? -1 : 1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)))
}
