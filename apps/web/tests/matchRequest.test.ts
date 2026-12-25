import assert from 'node:assert/strict'
import test from 'node:test'
import type { WardrobeItem } from '@closet/types'
import { matchRequest } from '../src/features/plan/components/today-outfit-recommendation/matchRequest'

const coat: WardrobeItem = {
  id: 'coat', name: '울 더블 코트', category: 'outer', additionalCategories: [], subcategory: '코트',
  colorName: '블랙', colorHex: '#111111', classificationStatus: 'classified',
  createdAt: '2026-12-01', seasons: ['winter'], tags: [], wearCount: 0,
}

test('붙여 쓴 요청과 색상 별칭에서 분류가 끝난 활성 기준 옷을 모두 찾는다', () => {
  const jacket: WardrobeItem = { ...coat, id: 'jacket', category: 'midlayer', additionalCategories: ['outer'], name: '재킷', subcategory: '재킷' }
  const items: WardrobeItem[] = [
    coat, jacket, { ...coat, name: '흰 코트', colorName: '화이트' }, { ...coat, name: '니트', category: 'top' },
    { ...coat, archivedAt: '2026-12-01' }, { ...coat, classificationStatus: 'pending' },
  ]
  for (const text of ['검은색아우터 중심으로 코디좀해주셈', '내 옷장에서 검정 외투로 추천해줘!', '블랙 아우터']) {
    assert.deepEqual(matchRequest(text, items), [coat, jacket])
  }
  assert.deepEqual(matchRequest('검은 자켓으로 코디해줘', items), [jacket])
  assert.deepEqual(matchRequest('울 더블 코트 위주로 추천해 주세요', items), [coat])
})

test('요청 조건을 찾지 못하면 전체 옷장으로 넓히지 않는다', () => {
  assert.deepEqual(matchRequest('검은색', [{ ...coat, category: 'other' }]), [])
  for (const text of ['', '코디 추천해줘', '검은색 아우터 빼고 추천해줘', '흰색 코트', '보라색 스커트']) {
    assert.deepEqual(matchRequest(text, [coat]), [])
  }
})
