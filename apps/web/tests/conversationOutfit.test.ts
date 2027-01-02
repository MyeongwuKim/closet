import assert from 'node:assert/strict'
import test from 'node:test'
import type { ClothingCategory, TodayOutfitRecommendation, WardrobeItem } from '@closet/types'
import { applyForecastSeason, conversationMessages, newConversationRequest, planConversation, type OutfitSelection } from '../src/features/plan/utils/conversationOutfit'
import { parseConversationReplacement } from '../src/features/plan/utils/conversationReplacement'

const date = '2026-12-28'

function item(id: string, name: string, category: ClothingCategory, subcategory: string): WardrobeItem {
  return {
    id, name, category, subcategory, additionalCategories: [], classificationStatus: 'classified',
    colorName: '블랙', colorHex: '#111111', createdAt: date, seasons: ['winter'], tags: [], wearCount: 0,
  }
}
const coat = item('coat', '더플코트', 'outer', '코트')
const parka = item('parka', '다운 점퍼', 'outer', '패딩')
const knit = item('knit', '울 풀오버', 'top', '니트')
const shirt = item('shirt', '옥스퍼드 셔츠', 'top', '셔츠')
const pants = item('pants', '코듀로이 팬츠', 'bottom', '와이드 팬츠')
const slacks = item('slacks', '세미와이드 슬랙스', 'bottom', '슬랙스')
const wardrobe = [coat, parka, knit, shirt, pants, slacks]

test('맞춤법이나 날짜 줄임말과 관계없이 내일의 편안한 출근 조건과 원문을 전달한다', () => {
  for (const message of ['내일 입게 편안한 출근록좀 만들어줘', '낼 편한 출근룩 ㄱㄱ']) {
    const plan = planConversation(message, wardrobe, date)
    assert.equal(plan.kind, 'request')
    assert.equal(plan.request.message, message)
    assert.equal(plan.request.date, '2026-12-29')
    assert.equal(plan.request.filters.occasion, 'work')
    assert.equal(plan.request.filters.comfortPreferred, true)
    assert.deepEqual(plan.request.filters.requiredItemIds, [])
  }
})

test('검정 코트 데이트룩은 색과 종류를 상품명으로 등록한 경우에도 다른 검정 코트까지 비교한다', () => {
  const other = item('other', '검정 코트', 'outer', '코트')
  const plan = planConversation('검정 코트로 깔끔한 데이트룩 짜줘', [...wardrobe, other], date)
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.occasion, 'date')
  assert.deepEqual(plan.request.filters.candidateItemIds, [coat.id, other.id])
  assert.deepEqual(plan.request.filters.requiredItemIds, [])
})

test('검정 코트와 흰 이너는 하의나 다른 역할의 흰 옷으로 대체하지 않는다', () => {
  const whiteCoat = { ...coat, id: 'white-coat', name: '싱글 코트', colorName: '화이트' }
  const whiteTop = { ...shirt, colorName: '화이트' }
  const whitePants = { ...pants, colorName: '화이트' }
  const items = [whiteCoat, coat, whitePants, knit]
  for (const message of ['검정 코트에 흰 이너', '코트는 검정이고 이너는 흰색으로']) {
    const plan = planConversation(message, [...items, whiteTop], date)
    assert.equal(plan.kind, 'request')
    assert.deepEqual(plan.request.filters.requiredItemIds, [coat.id, shirt.id])
    assert.equal(plan.request.filters.preferredColorItemIds, undefined)
    assert.equal(planConversation(message, items, date).kind, 'notice')
  }
})

test('옷장에서 고른 옷은 전부 필수로 유지하고, 한 벌이라도 없거나 계절이 다르면 요청하지 않는다', () => {
  const ids = [knit.id, pants.id]
  const plan = (items: WardrobeItem[]) => planConversation('이 옷으로 코디해 줘', items, date, null, undefined, undefined, undefined, ids)
  const first = plan(wardrobe)
  assert.equal(first.kind, 'request')
  assert.deepEqual(first.request.filters.requiredItemIds, ids)
  const edit = planConversation('출근할 때 입을 거야', wardrobe, date, null, undefined, undefined, first.request)
  assert.equal(edit.kind, 'request')
  assert.deepEqual(edit.request.filters.requiredItemIds, ids)
  assert.deepEqual(newConversationRequest(edit.request, wardrobe).filters.requiredItemIds, ids)
  assert.equal(plan([knit, slacks]).kind, 'notice')
  assert.equal(plan([knit, { ...pants, seasons: ['summer'] }]).kind, 'notice')
})

function choice(...items: WardrobeItem[]): TodayOutfitRecommendation {
  return {
    date, items, ready: true, season: 'winter', headline: '겨울 코디', summary: '설명', style: null,
    reasons: [], profileSummary: [], model: 'fixture', source: 'fallback', colorSchemeApplied: true,
  }
}

function selection(): OutfitSelection {
  const plan = planConversation('검은 아우터로 무채색 코디해 줘', wardrobe, date)
  assert.equal(plan.kind, 'request')
  return {
    request: plan.request, index: 0,
    choices: [choice(coat, knit, pants), choice(coat, shirt, slacks), choice(coat, knit, slacks)],
  }
}

test('직접 교체는 현재 보던 코디를 사용하고 번호를 지정하면 그 코디의 한 벌을 고른다', () => {
  const last = selection()
  for (const message of ['두 번째 코디에서 바지만', '2번 코디의 바지만 바꿔 줘', '코디 2에서 바지만 교체해 주세요']) {
    const swap = parseConversationReplacement(message, last, wardrobe)
    assert.equal(swap?.kind, 'swap', message)
    assert.equal(swap.index, 1)
    assert.equal(swap.targetItemId, slacks.id)
  }
  assert.equal(last.index, 0)
  last.index = 1
  for (const message of ['이너만 더 밝게', '밝은 이너', '이너를 밝게 바꿔 줘', '이너만 더 밝은 색으로 바꿔줘']) {
    assert.deepEqual(parseConversationReplacement(message, last, wardrobe),
      { kind: 'swap', index: 1, targetItemId: shirt.id, brightness: 'lighter' }, message)
  }
  assert.deepEqual(parseConversationReplacement('상의만 어둡게', last, wardrobe),
    { kind: 'swap', index: 1, targetItemId: shirt.id, brightness: 'darker' })
  assert.deepEqual(parseConversationReplacement('더 따뜻한 겉옷으로', last, wardrobe),
    { kind: 'swap', index: 1, targetItemId: coat.id, warmer: true })
  assert.deepEqual(parseConversationReplacement('다른 아우터', last, wardrobe),
    { kind: 'swap', index: 1, targetItemId: coat.id })
  assert.deepEqual(parseConversationReplacement('바지만 바꿔 줄 수 있어?', last, wardrobe),
    { kind: 'swap', index: 1, targetItemId: slacks.id })
  const otherCoat = { ...coat, id: 'other' }
  assert.deepEqual(parseConversationReplacement('바지는 그대로 두고 코트만 바꿔줘', last, [...wardrobe, otherCoat]),
    { kind: 'swap', index: 1, targetItemId: coat.id, allowedItemIds: [otherCoat.id] })
  assert.deepEqual(last.request.pinned, [])
})

test('교체한 옷과 제외 조건은 그 코디에서 다시 요청할 때만 반영한다', () => {
  const last = selection()
  const original = last.choices[0]
  last.request.filters.requiredItemIds = [coat.id]
  last.request.filters.candidateItemIds = undefined
  last.request.anchors = [coat.id]
  assert.equal(parseConversationReplacement('다른 아우터', last, wardrobe)?.kind, 'notice')
  last.choices[0] = { ...choice(parka, knit, pants), changes: { previous: original, picked: [parka.id], removed: [coat.id] } }
  const modify = (index: number) => {
    const plan = planConversation('편안한 룩 추천해줘', wardrobe, date, null, { ...last, index }, undefined, undefined, undefined, 'change')
    assert.equal(plan.kind, 'request')
    return plan.request.filters
  }
  assert.deepEqual(modify(0).requiredItemIds, [parka.id])
  assert.deepEqual(modify(0).excludedItemIds, [coat.id])
  assert.deepEqual(modify(1).requiredItemIds, [coat.id])
  assert.deepEqual(modify(1).excludedItemIds, [])
  last.choices[0] = original
  assert.deepEqual(modify(0).requiredItemIds, [coat.id])
  assert.deepEqual(modify(0).excludedItemIds, [])
})

test('종류·상품·색을 명시한 교체는 그 조건에 맞는 새 옷만 허용한다', () => {
  const last = selection()
  const shoes = item('shoes', '더비', 'shoes', '구두')
  const sneakers = item('sneakers', '캔버스화', 'shoes', '스니커즈')
  const boots = item('boots', '부츠', 'shoes', '부츠')
  const white = { ...shirt, id: 'cream', name: '옥스퍼드', colorName: '화이트' }
  last.choices[0].items.push(shoes)
  const items = [...wardrobe, white, shoes, sneakers, boots]
  for (const [message, targetItemId, allowed] of [
    ['신발을 스니커즈로', shoes.id, sneakers.id], ['구두 대신 운동화로', shoes.id, sneakers.id],
    ['코트 말고 패딩', coat.id, parka.id], ['코트 아니 패딩으로', coat.id, parka.id],
    ['다른 흰 이너로', knit.id, white.id], ['이너만 흰색으로 바꿔줘', knit.id, white.id],
    ['옥스퍼드 셔츠로 바꿔 줘', knit.id, shirt.id], ['바지를 슬랙스로 교체', pants.id, slacks.id],
  ]) {
    assert.deepEqual(parseConversationReplacement(message, last, items),
      { kind: 'swap', index: 0, targetItemId, allowedItemIds: [allowed] }, message)
  }
})

test('고정된 옷과 없는 번호·부위·후보는 교체 안내로 종료하고 유료 추천을 준비하지 않는다', () => {
  const last = selection()
  const missing = wardrobe.filter(x => x !== parka)
  for (const message of ['코트 말고 패딩', '다른 아우터', '신발을 스니커즈로', '4번 코디의 이너만 더 밝게']) {
    assert.equal(parseConversationReplacement(message, last, missing)?.kind, 'notice', message)
  }
  assert.equal(parseConversationReplacement('신발을 메리제인으로 바꿔줘', last, wardrobe)?.kind, 'notice')
  assert.equal(parseConversationReplacement('바지만 바꿔 줘', last, wardrobe.filter(x => x !== knit))?.kind, 'notice')
  const paused: WardrobeItem[] = [...missing, { ...parka, wearAvoidanceReason: 'fit_issue' }]
  assert.equal(parseConversationReplacement('다른 아우터', last, paused)?.kind, 'notice')
  last.request.filters.excludedItemIds = [slacks.id]
  assert.equal(parseConversationReplacement('바지만 바꿔 줘', last, wardrobe)?.kind, 'notice')
  last.request.filters.excludedItemIds = []
  last.request.pinned = [pants.id]
  last.request.directItemIds = [coat.id]
  for (const message of ['바지만 바꿔 줘', '두 번째 코디에서 이너만 더 밝게', '코트 말고 패딩']) {
    const notice = parseConversationReplacement(message, last, wardrobe)
    assert.equal(notice?.kind, 'notice', message)
    assert.match(notice.note, /고정|직접/)
  }
})

test('스타일·날짜·복합 변경과 근거·날씨·고정·복원은 기존 대화 판정에 맡긴다', () => {
  for (const message of ['편안한 룩 추천해줘', '좀 더 밝게', '바지만 바꾸고 캐주얼하게', '코트로 데이트룩 추천해줘',
    '검은 코트에 흰 이너', '바지와 이너를 바꿔 줘', '내일은 다른 아우터', '왜 이 바지야?', '이너는 어때?',
    '이 코트로 추울까?', '바지만 고정해 줘', '이전 바지로 복원', '아까 두 번째 코디 보여줘',
    '바지를 남성적인 느낌으로 바꿔줘', '코트를 출근룩으로 바꿔줘', '이너를 봄에 맞는 색으로 바꿔 줘']) {
    assert.equal(parseConversationReplacement(message, selection(), wardrobe), undefined, message)
  }
})

test('검은 아우터 후보에서 직접 고른 옷과 무채색 조건을 새 추천에 전달한다', () => {
  const plan = planConversation('검은색 아우터로 해서 무채색 코디할래', wardrobe, date, null, undefined, parka.id)
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.scheme, 'achromatic')
  assert.equal(plan.request.filters.strictColorScheme, true)
  assert.deepEqual(plan.request.filters.requiredItemIds, [parka.id])
  assert.deepEqual(plan.request.candidates[0].map(item => item.id), [coat.id, parka.id])
})

test('기존 후보에서 바지만 바뀌고 나머지가 같은 조합은 무료로 연다', () => {
  const last = selection()
  const plan = planConversation('바지만 바꿔줘', wardrobe, date, null, last)
  assert.equal(plan.kind, 'choice')
  assert.equal(plan.index, 2)
  assert.equal(last.index, 0)
})

test('상의까지 바뀐 후보밖에 없으면 이전 바지를 제외하고 나머지를 고정해 새 추천을 준비한다', () => {
  const last = selection()
  last.choices.pop()
  const plan = planConversation('바지만 바꿔줘', wardrobe, date, null, last)
  assert.equal(plan.kind, 'request')
  assert.deepEqual(new Set(plan.request.filters.requiredItemIds), new Set([coat.id, knit.id, slacks.id]))
  assert.deepEqual(plan.request.filters.excludedItemIds, [pants.id])
  assert.equal(plan.request.scheme, last.request.scheme)
})

test('기존 후보가 있어도 밝기와 스타일 조건을 바꾸면 새로운 추천을 준비한다', () => {
  const last = selection()
  const plan = planConversation('바지만 좀 더 밝게 바꿔줘. 캐주얼하게', wardrobe, date, null, last)
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.occasion, 'casual')
  assert.equal(plan.request.filters.brightness, 'lighter')
  assert.equal(plan.request.scheme, 'achromatic')
  assert.deepEqual(plan.request.filters.excludedItemIds, [pants.id])
})

test('니트와 바지 고정은 무료이며 코트를 패딩으로 바꿔도 고정한 두 벌은 유지한다', () => {
  const last = selection()
  const fixed = planConversation('니트랑 바지는 유지해 줘', wardrobe, date, null, last)
  assert.equal(fixed.kind, 'choice')
  assert.deepEqual(new Set(fixed.pinned), new Set([knit.id, pants.id]))
  last.request.pinned = fixed.pinned!
  assert.equal(planConversation('바지만 바꿔줘', wardrobe, date, null, last).kind, 'notice')
  const plan = planConversation('코트 말고 패딩으로', wardrobe, date, null, last)
  assert.equal(plan.kind, 'request')
  assert.deepEqual(new Set(plan.request.filters.requiredItemIds), new Set([knit.id, pants.id, parka.id]))
  assert.deepEqual(plan.request.filters.excludedItemIds, [coat.id])
})

test('코디 번호·직전 조합 복원과 내일 날씨 질문은 새 추천을 준비하지 않는다', () => {
  const last = selection()
  const restored = planConversation('아까 두 번째가 더 나아', wardrobe, date, null, last)
  assert.equal(restored.kind, 'choice')
  assert.equal(restored.index, 1)
  assert.equal(planConversation('4번 보여줘', wardrobe, date, null, last).kind, 'notice')
  assert.equal(planConversation('이전 바지로 복원', wardrobe, date, null, last).kind, 'previous')
  assert.deepEqual(planConversation('내일 입기엔 추울까?', wardrobe, date, null, last), { kind: 'weather', tomorrow: true })
})

test('추천 보류 중인 옷을 후보와 대안에서 빼고 일시 보류는 재개일부터 다시 허용한다', () => {
  const items: WardrobeItem[] = [
    { ...coat, wearAvoidanceReason: 'temporarily_unused', recommendationResumeOn: '2026-12-29' },
    { ...parka, wearAvoidanceReason: 'fit_issue' }, knit, pants,
  ]
  const missing = planConversation('검은 코트 추천해줘', items, date)
  assert.equal(missing.kind, 'notice')
  assert.deepEqual(missing.suggestions, [])
  const resumed = planConversation('검은 아우터로 추천', items, '2026-12-29')
  assert.equal(resumed.kind, 'request')
  assert.deepEqual(resumed.request.candidates[0].map(item => item.id), [coat.id])
})

test('추천 후 하의 후보가 보류되면 이전 조합에서 그 옷을 다시 꺼내지 않는다', () => {
  const items: WardrobeItem[] = [...wardrobe.filter(item => item.id !== slacks.id),
    { ...slacks, wearAvoidanceReason: 'fit_issue' }, item('other', '치노 팬츠', 'bottom', '치노 팬츠')]
  const plan = planConversation('바지만 바꿔줘', items, date, null, selection())
  assert.equal(plan.kind, 'request')
  assert.ok(plan.request.filters.requiredItemIds.includes('other'))
  assert.ok(!plan.request.filters.requiredItemIds.includes(slacks.id))
})

test('교체하지 않을 상의가 보류되면 그 옷이 든 기존 코디로 자동 교체하지 않는다', () => {
  const items: WardrobeItem[] = wardrobe.map(item => item.id === knit.id ? { ...item, wearAvoidanceReason: 'fit_issue' } : item)
  assert.equal(planConversation('바지만 바꿔줘', items, date, null, selection()).kind, 'notice')
})

test('내일 예보를 반영하고 후속 질문에서도 내일 날짜와 명시한 계절·옷을 지킨다', () => {
  const plan = planConversation('내일 출근룩 추천해 줘', wardrobe, date)
  assert.equal(plan.kind, 'request')
  const request = applyForecastSeason(plan.request, 'autumn', wardrobe)
  assert.equal(request.season, 'autumn')
  assert.equal(applyForecastSeason({ ...plan.request, explicitSeason: 'winter' }, 'autumn', wardrobe).season, 'winter')
  assert.equal(applyForecastSeason(selection().request, 'autumn', wardrobe).season, 'winter')
  const last = { ...selection(), request }
  assert.deepEqual(planConversation('입어도 될까?', wardrobe, date, null, last), { kind: 'weather', tomorrow: true })
  assert.deepEqual(planConversation('오늘 입어도 될까?', wardrobe, date, null, last), { kind: 'weather', tomorrow: false })
})

test('색 중심 요청은 사용 가능한 옷 중 하나 이상을 포함하되 특정 옷을 고정하지 않는다', () => {
  const items: WardrobeItem[] = [coat, shirt, { ...pants, colorName: '그레이' }, { ...parka, wearAvoidanceReason: 'fit_issue' },
    { ...knit, archivedAt: date }, { ...slacks, seasons: ['summer'] },
    item('boots', '부츠', 'shoes', '부츠'), item('bag', '가방', 'accessory', '가방')]
  const result = planConversation('검정색으로 해서 남성적 코디해줘', items, date)
  assert.equal(result.kind, 'request')
  assert.deepEqual(result.request.labels, ['검정색', '남성적'])
  assert.deepEqual(result.request.filters.requiredItemIds, [])
  assert.deepEqual(result.request.filters.preferredColorItemIds, ['coat', 'shirt'])
  assert.equal(result.request.filters.mood, 'masculine')
  assert.deepEqual(applyForecastSeason(result.request, 'summer', items).filters.preferredColorItemIds, ['slacks'])
  assert.equal(applyForecastSeason(result.request, 'spring', items).season, 'winter')
  const last = { request: result.request, index: 0, choices: [choice(coat, shirt, pants)] }
  const next = planConversation('더 밝게', items, date, null, last)
  assert.equal(next.kind, 'request')
  assert.deepEqual(next.request.filters.preferredColorItemIds, ['coat', 'shirt'])
  assert.equal(next.request.filters.mood, 'masculine')
  const casual = planConversation('남성적인 느낌 말고 캐주얼하게', items, date, null, last)
  assert.equal(casual.kind, 'request')
  assert.equal(casual.request.filters.mood, undefined)
  assert.equal(casual.request.filters.occasion, 'casual')
  const changed = planConversation('검정색 말고 더 밝게', items, date, null, last)
  assert.equal(changed.kind, 'request')
  assert.equal(changed.request.filters.preferredColorItemIds, undefined)
  assert.ok(changed.request.filters.excludedItemIds.includes(coat.id))
  assert.equal(changed.request.filters.brightness, 'lighter')
  const missing = planConversation('화이트로 매니시하게', items, date)
  assert.equal(missing.kind, 'notice')
  assert.match(missing.note, /화이트/)
})

test('기존 무료 후보가 있어도 분위기를 새로 지정하면 확인을 준비한다', () => {
  const plan = planConversation('바지만 남성적인 느낌으로 바꿔줘', wardrobe, date, null, selection())
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.mood, 'masculine')
  assert.ok(!('preferredColorItemIds' in plan.request.filters))
})

test('같은 색 의류가 많아도 중복 없이 최대 200개만 전달한다', () => {
  const many = Array.from({ length: 201 }, (_, index) => ({ ...coat, id: 'coat-' + index }))
  const plan = planConversation('블랙으로', [coat, coat, ...many], date)
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.preferredColorItemIds?.length, 200)
  assert.equal(new Set(plan.request.filters.preferredColorItemIds).size, 200)
})

test('옷이나 색을 명시하지 않은 상황과 앞선 코디에 대한 의견도 새 요청으로 준비한다', () => {
  const first = planConversation('첫 소개팅인데 너무 꾸민 티는 안 났으면 좋겠어', wardrobe, date)
  assert.equal(first.kind, 'request')
  assert.equal(first.request.message, '첫 소개팅인데 너무 꾸민 티는 안 났으면 좋겠어')
  assert.deepEqual(first.request.filters.requiredItemIds, [])
  const next = planConversation('아까보다 덜 딱딱했으면 좋겠어', wardrobe, date, null, selection())
  assert.equal(next.kind, 'request')
  assert.deepEqual(next.request.anchors, [coat.id])
})

test('이미 받은 코디의 이유는 추가 추천 없이 선택 중인 코디에서 꺼낸다', () => {
  const last = selection()
  last.index = 1
  last.choices[1].summary = '셔츠의 밝은 색이 코트와 대비돼요.'
  last.choices[1].reasons = ['바지 밑단을 한 번 접어 보세요.']
  const plan = planConversation('왜 이 조합이야?', wardrobe, date, null, last)
  assert.equal(plan.kind, 'notice')
  assert.match(plan.note, /셔츠의 밝은 색/)
  assert.match(plan.note, /바지 밑단/)
})

test('확인 중에 취향을 덧붙이면 먼저 고른 옷과 상황을 함께 반영한다', () => {
  const first = planConversation('첫 소개팅에 검정 아우터', wardrobe, date, null, undefined, parka.id)
  assert.equal(first.kind, 'request')
  const more = planConversation('너무 꾸민 티 안 나게', wardrobe, date, null, undefined, parka.id, first.request)
  assert.equal(more.kind, 'request')
  assert.deepEqual(more.request.leadIn, ['첫 소개팅에 검정 아우터'])
  assert.deepEqual(more.request.filters.requiredItemIds, [parka.id])
})

test('앞선 코디를 그대로 입겠다는 요청에만 직전 옷들을 모두 고정한다', () => {
  const last = selection()
  const plan = planConversation('그대로 입고 저녁에 공연도 보러 갈 거야', wardrobe, date, null, last)
  assert.equal(plan.kind, 'request')
  assert.deepEqual(plan.request.filters.requiredItemIds, [coat.id, knit.id, pants.id])
  assert.deepEqual(plan.request.anchors, [coat.id])
  assert.equal(planConversation('이 코디는 왜 추천했어?', wardrobe, date, null, last).kind, 'notice')
  assert.equal(planConversation('왜 이렇게 어두워? 더 밝게 해 줘', wardrobe, date, null, last).kind, 'request')
})

test('검정 아우터 데이트룩은 조건에 맞는 여러 옷을 모델에 맡기고 수동 선택은 한 벌로 고정한다', () => {
  const prompt = '검정색아우터로 기반 데이트룩 만들어줘'
  const plan = planConversation(prompt, wardrobe, date)
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.occasion, 'date')
  assert.deepEqual(plan.request.filters.candidateItemIds, [coat.id, parka.id])
  assert.deepEqual(plan.request.filters.requiredItemIds, [])
  const pick = planConversation(prompt, wardrobe, date, null, undefined, parka.id)
  assert.equal(pick.kind, 'request')
  assert.deepEqual(pick.request.filters.requiredItemIds, [parka.id])
  assert.equal(pick.request.filters.candidateItemIds, undefined)
})

test('직접 고른 코트에 다른 옷을 추가하면 두 벌 모두 포함하고 처음부터 요청하면 선택을 푼다', () => {
  const draft = planConversation('출근룩 만들어 줘', wardrobe, date, null, undefined, undefined, undefined, [coat.id])
  assert.equal(draft.kind, 'request')
  const more = planConversation('옥스퍼드 셔츠와 같이', wardrobe, date, null, undefined, undefined, draft.request)
  assert.equal(more.kind, 'request')
  assert.deepEqual(more.request.filters.requiredItemIds, [coat.id, shirt.id])
  assert.equal(more.request.filters.occasion, 'work')
  const reset = planConversation('처음부터 데이트룩', wardrobe, date, null, undefined, undefined, draft.request)
  assert.equal(reset.kind, 'request')
  assert.deepEqual(reset.request.filters.requiredItemIds, [])
})

test('데이트 코디를 더 편하게 바꾸면 약속을 유지하고 독립 요청에는 이전 코트와 배색을 강제하지 않는다', () => {
  const last = selection()
  last.request.filters.occasion = 'date'
  const tweak = planConversation('좀 더 편하게 해줘', wardrobe, date, null, last)
  assert.equal(tweak.kind, 'request')
  assert.equal(tweak.request.filters.occasion, 'date')
  assert.deepEqual(tweak.request.anchors, [coat.id])
  for (const message of ['편안한 룩 추천해줘', '편안한룩으로 해줘', '내일 출근룩 추천해줘']) {
    const fresh = planConversation(message, wardrobe, date, null, last)
    assert.equal(fresh.kind, 'request')
    assert.equal(fresh.request.filters.occasion, message.includes('출근') ? 'work' : 'casual')
    assert.deepEqual(fresh.request.filters.requiredItemIds, [])
    assert.equal(fresh.request.scheme, 'auto')
  }
})

test('결과에서 직접 변경하면 같은 문장도 기존 약속과 날짜, 고정·제외·배색 조건을 유지한다', () => {
  const first = planConversation('내일 겨울 데이트룩으로 패딩 말고 무채색 코디', wardrobe, date)
  assert.equal(first.kind, 'request')
  const last = { ...selection(), request: { ...first.request, pinned: [knit.id] } }
  const message = '편안한 룩 추천해줘'
  const edit = planConversation(message, wardrobe, date, null, last, undefined, undefined, undefined, 'change')
  assert.equal(edit.kind, 'request')
  assert.equal(edit.request.date, '2026-12-29')
  assert.equal(edit.request.explicitSeason, 'winter')
  assert.equal(edit.request.filters.occasion, 'date')
  assert.equal(edit.request.filters.comfortPreferred, true)
  assert.deepEqual(edit.request.filters.requiredItemIds, [knit.id])
  assert.deepEqual(edit.request.filters.excludedItemIds, [parka.id])
  assert.equal(edit.request.scheme, 'achromatic')
  assert.equal(edit.request.filters.strictColorScheme, true)
  assert.deepEqual(conversationMessages([last], edit.request), [first.request.message, message])
  const fresh = planConversation(message, wardrobe, date)
  assert.equal(fresh.kind, 'request')
  assert.equal(fresh.request.date, date)
  assert.equal(fresh.request.filters.occasion, 'casual')
  assert.deepEqual(fresh.request.filters.requiredItemIds, [])
  assert.deepEqual(fresh.request.filters.excludedItemIds, [])
})

test('직접 입력에서 새 날짜·목적은 반영하고 직접 선택한 상품은 유지한다', () => {
  const first = planConversation('내일 데이트룩', wardrobe, date, null, undefined, undefined, undefined, [coat.id])
  assert.equal(first.kind, 'request')
  const last = { ...selection(), request: first.request }
  const edit = planConversation('오늘 출근룩으로 추천해줘', wardrobe, date, null, last, undefined, undefined, undefined, 'change')
  assert.equal(edit.kind, 'request')
  assert.equal(edit.request.date, date)
  assert.equal(edit.request.filters.occasion, 'work')
  assert.deepEqual(edit.request.directItemIds, [coat.id])
  assert.deepEqual(edit.request.filters.requiredItemIds, [coat.id])
  const broader = planConversation('아우터로 편안한 룩 추천해줘', wardrobe, date, null, last, undefined, undefined, undefined, 'change')
  assert.equal(broader.kind, 'request')
  assert.deepEqual(broader.request.filters.requiredItemIds, [coat.id])
  assert.equal(broader.request.filters.candidateItemIds, undefined)
})

test('변경 화면에서 분위기만 바꾸면 처음에 자동 비교한 후보를 특정 옷으로 고정하지 않는다', () => {
  const last = selection()
  const change = planConversation('편안한 룩 추천해줘', wardrobe, date, null, last, undefined, undefined, undefined, 'change')
  assert.equal(change.kind, 'request')
  assert.deepEqual(change.request.filters.requiredItemIds, [])
  assert.deepEqual(change.request.filters.candidateItemIds, [coat.id, parka.id])
  assert.deepEqual(change.request.candidates[0], [coat, parka])
})

test('확인 전에 새 룩을 요청해도 이전 상황과 옷을 강제하지 않는다', () => {
  const first = planConversation('검정 아우터 데이트룩 추천해줘', wardrobe, date)
  assert.equal(first.kind, 'request')
  const next = planConversation('편안한 룩 추천해줘', wardrobe, date, null, undefined, undefined, first.request)
  assert.equal(next.kind, 'request')
  assert.equal(next.request.filters.occasion, 'casual')
  assert.equal(next.request.filters.candidateItemIds, undefined)
})

test('처음부터 요청 후 확인 중에 조건을 추가해도 앞선 원문과 코디를 되살리지 않는다', () => {
  const last = selection()
  const reset = planConversation('처음부터 출근룩', wardrobe, date, null, last)
  assert.equal(reset.kind, 'request')
  const more = planConversation('좀 더 밝게', wardrobe, date, null, last, undefined, reset.request)
  assert.equal(more.kind, 'request')
  assert.equal(more.request.startsContext, 'reset')
  assert.deepEqual(conversationMessages([last], more.request), ['처음부터 출근룩', '좀 더 밝게'])
  assert.deepEqual(more.request.filters.requiredItemIds, [])
})

test('다른 약속을 말하면 이전 코트가 없어도 새 코디를 준비한다', () => {
  const plan = planConversation('오늘 회사 면접이 있어', wardrobe.filter(item => item.id !== coat.id), date, null, selection())
  assert.equal(plan.kind, 'request')
  assert.equal(plan.request.filters.occasion, 'work')
  assert.equal(plan.request.scheme, 'auto')
  assert.deepEqual(plan.request.filters.requiredItemIds, [])
})

test('모델이 새 요청으로 판단하면 로컬에서 붙인 이전 조건과 확인 전 발화를 다음 요청에 넘기지 않는다', () => {
  const last = selection()
  const request = newConversationRequest({ ...last.request, leadIn: ['데이트룩'], message: '편안한 룩으로 해줘' }, wardrobe)
  assert.deepEqual(request.anchors, [])
  assert.equal(request.scheme, 'auto')
  assert.equal(request.filters.occasion, 'casual')
  assert.deepEqual(conversationMessages([last], request), ['편안한 룩으로 해줘'])
})

test('출근룩에 편안함을 추가하고 코트를 직접 고른 경우에만 지정한 코트를 유지한다', () => {
  const first = planConversation('출근룩 추천해줘', wardrobe, date)
  assert.equal(first.kind, 'request')
  const last = { ...selection(), request: first.request }
  const more = planConversation('좀 편하게 해줘', wardrobe, date, null, last)
  assert.equal(more.kind, 'request')
  assert.equal(more.request.filters.occasion, 'work')
  assert.equal(more.request.filters.comfortPreferred, true)
  assert.deepEqual(more.request.filters.requiredItemIds, [])
  assert.ok(more.request.labels.includes('편안한 출근룩'))
  const selected = planConversation('더플코트로 편안한 출근룩', wardrobe, date)
  assert.equal(selected.kind, 'request')
  assert.deepEqual(selected.request.filters.requiredItemIds, [coat.id])
  assert.equal(selected.request.filters.comfortPreferred, true)
  const next = { ...last, request: selected.request }
  const change = planConversation('좀 더 밝게', wardrobe, date, null, next)
  assert.equal(change.kind, 'request')
  assert.equal(change.request.filters.comfortPreferred, true)
  const fresh = planConversation('데이트룩 추천해줘', wardrobe, date, null, next)
  assert.equal(fresh.kind, 'request')
  assert.equal(fresh.request.filters.comfortPreferred, undefined)
  const clear = planConversation('편한 느낌 말고 포멀하게', wardrobe, date, null, next)
  assert.equal(clear.kind, 'request')
  assert.equal(clear.request.filters.comfortPreferred, undefined)
})

test('스트릿 표기와 오타를 같은 분위기로 표시하고 정정과 목적을 구분한다', () => {
  for (const message of ['스트릿', '스트리드', '스트리트', '스트릿룩 추천해줘']) {
    const plan = planConversation(message, wardrobe, date)
    assert.equal(plan.kind, 'request')
    assert.deepEqual(plan.request.labels, ['스트릿'])
    assert.equal(plan.request.filters.mood, 'street')
    assert.equal(plan.request.season, 'winter')
    assert.deepEqual(conversationMessages([], plan.request), [message])
  }
  const corrected = planConversation('스트릿 말고 남성적으로', wardrobe, date)
  assert.equal(corrected.kind, 'request')
  assert.equal(corrected.request.filters.mood, 'masculine')
  const work = planConversation('스트리드 출근룩', wardrobe, date)
  assert.equal(work.kind, 'request')
  assert.deepEqual(work.request.labels, ['스트릿', '출근룩'])
  const cancel = planConversation('스트릿은 빼줘', wardrobe, date, null, undefined, undefined, work.request)
  assert.equal(cancel.kind, 'request')
  assert.equal(cancel.request.filters.mood, undefined)
})
