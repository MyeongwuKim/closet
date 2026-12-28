import assert from 'node:assert/strict'
import test from 'node:test'
import type { WardrobeItem } from '@closet/types'
import { clearStudioFilters, indexWearTemperatures, studioCandidates, type StudioFilters } from '../src/features/lookbook/utils/studioWardrobeFilters'

function item(id: string, overrides: Partial<WardrobeItem> = {}): WardrobeItem {
  return {
    id, name: id, category: 'bottom', additionalCategories: [], classificationStatus: 'classified',
    colorName: '차콜', colorHex: '#444444', createdAt: '2026-10-20T00:00:00Z',
    seasons: ['autumn'], tags: ['출근'], wearCount: 0, ...overrides,
  }
}

const items = [
  item('데님', { brandName: 'COS', lastWornAt: '2026-10-23', subcategory: '청바지' }),
  item('면바지', { brandName: 'A', createdAt: '2026-10-22T00:00:00Z' }),
  item('슬랙스', { tags: ['외출'], seasons: ['summer'] }),
  item('린넨', { createdAt: '2026-10-11T00:00:00Z' }),
]
const ranges = indexWearTemperatures([
  { records: [{ temperatureC: 10 }, { temperatureC: 14.9 }, { temperatureC: 15 }],
    outfit: { items: [{ wardrobeItemId: '데님' }, { wardrobeItemId: '면바지' }] } },
  { records: [{ temperatureC: -5 }, { temperatureC: null }], outfit: { items: [{ wardrobeItemId: '데님' }] } },
  { records: [{ temperatureC: null }], outfit: { items: [{ wardrobeItemId: '슬랙스' }] } },
])

test('날짜가 여러 개인 코디의 모든 옷을 구간별로 중복 없이 찾고 기온 경계를 구분한다', () => {
  assert.deepEqual([...ranges.get('데님')!], ['10to15', '15to20', 'under5'])
  assert.deepEqual([...ranges.get('면바지')!], ['10to15', '15to20'])
  assert.deepEqual(studioCandidates(items, { ...clearStudioFilters, temperatures: ['10to15', '15to20'] }, ranges), [items[1], items[0]])
})

test('기온 미기록에는 기온이 전혀 없거나 입은 적이 없는 옷만 포함하고 조회 전에는 판정하지 않는다', () => {
  const filters = { ...clearStudioFilters, temperatures: ['unknown'] }
  assert.deepEqual(studioCandidates(items, filters), [])
  assert.deepEqual(studioCandidates(items, filters, ranges), [items[2], items[3]])
})

test('같은 필터의 복수 선택, 계절, 검색, 태그, 브랜드 미지정, 최근 착용 제외와 정렬을 조합한다', () => {
  const apply: StudioFilters = { ...clearStudioFilters, brands: [' cos ', ''], season: 'autumn', tags: ['출근'], order: 'oldest' }
  const recent = { today: '2026-10-24', intervalDays: 3 }
  assert.deepEqual(studioCandidates(items, apply), [items[3], items[0]])
  assert.deepEqual(studioCandidates(items, apply, ranges, recent), [items[3]])
  assert.deepEqual(studioCandidates(items, { ...apply, query: 'cos 출근', subcategory: '청바지' }), [items[0]])
})
