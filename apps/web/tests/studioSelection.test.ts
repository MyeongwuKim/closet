import assert from 'node:assert/strict'
import test from 'node:test'
import type { WardrobeItem } from '@closet/types'
import { studioSelection } from '../src/features/lookbook/utils/studioSelection'

function item(id: string, category: WardrobeItem['category']): WardrobeItem {
  return {
    id, name: id, category, additionalCategories: [], classificationStatus: 'classified', tags: [],
    colorName: '네이비', colorHex: '#112244', seasons: [], createdAt: '2026-10-01T00:00:00Z',
  }
}

test('원피스와 하의 충돌을 막고 이너를 다른 칸에서 다시 고르지 않는다', () => {
  const top = item('셔츠', 'top')
  const bottom = item('바지', 'bottom')
  const dress = item('원피스', 'dress')
  const base = { ...item('이너', 'top'), isBaseLayer: true }
  const items = [top, bottom, dress, base]
  const selection = studioSelection(items, [base, top, bottom], 'top', null)
  assert.equal(selection.pick(base.id), null)
  assert.equal(selection.pick(dress.id), null)
  assert.equal(studioSelection(items, [dress], 'bottom', null).pick(bottom.id), null)
  assert.deepEqual(studioSelection(items, [base, top], 'top', null).pick(dress.id), [base, dress])
})

test('겸용 옷을 중간 아우터로 넣을 때 지정한 한 벌만 바꾸고 대표 분류는 그대로 둔다', () => {
  const first = item('조끼', 'midlayer')
  const second = item('니트', 'midlayer')
  const jacket = item('재킷', 'outer')
  jacket.additionalCategories = ['midlayer']
  const items = [first, second, jacket]
  const selected = [first, second]
  assert.equal(studioSelection(items, selected, 'midlayer', null).pick(jacket.id), null)
  const next = studioSelection(items, selected, 'midlayer', first.id).pick(jacket.id)
  assert.deepEqual(next, [{ ...jacket, category: 'midlayer' }, second])
  assert.equal(jacket.category, 'outer')
})

test('삭제하거나 분류 중인 옷은 빠른 선택과 교체 목록 모두에서 제외한다', () => {
  const old = { ...item('코트', 'outer'), archivedAt: '2026-12-20T00:00:00Z' }
  const pending = { ...item('재킷', 'outer'), classificationStatus: 'pending' as const }
  const next = item('점퍼', 'outer')
  const items = [old, pending, next]
  assert.deepEqual(studioSelection(items, [], null, null).candidates, [next])
  assert.deepEqual(studioSelection(items, [old], 'outer', null).pick(next.id), [next])
})
