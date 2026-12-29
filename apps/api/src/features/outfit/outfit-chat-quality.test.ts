import assert from 'node:assert/strict'
import test from 'node:test'
import { casualOnlyCombinations, chatExamples, preferOccasionCombinations, validateChatLooks } from './outfit-chat-selection.js'
import { prefersCleanStyle } from './outfit-conversation.js'
import {
  buildOutfitCombinations, getColorHarmonyScore, preferWarmthFits,
  type OutfitRequestPreferences, type StyleRuleItem,
} from './outfit-style-rules.js'

// 모의 응답으로 후보 선별부터 최종 선택까지 비교한다. 자연어 이해와 실제 모델의 문장 품질은 측정하지 않는다.
function group(category: StyleRuleItem['category'], entries: [string, string, string][]): StyleRuleItem[] {
  return entries.map(([id, subcategory, colorHex]) => ({
    id, category, subcategory, name: id, colorHex, colorMode: 'solid', colorName: null,
    wearCount: 0, lastWornAt: null,
  }))
}

const wardrobe = [
  ...group('top', [
    ['골지 니트', '니트', '#232323'], ['레드 니트', '니트', '#B52222'],
    ['옥스퍼드 셔츠', '셔츠', '#EEEEEE'], ['그레이 맨투맨', '맨투맨', '#989898'],
    ['반팔 티셔츠', '티셔츠', '#333333'], ['반팔 셔츠', '셔츠', '#E0E0E0'],
  ]),
  ...group('bottom', [
    ['블랙 슬랙스', '슬랙스', '#191919'], ['치노 팬츠', '치노', '#A28360'],
    ['진청 데님', '데님', '#193B61'], ['연청 데님', '데님', '#729DD7'],
    ['회색 조거', '조거', '#787878'], ['차콜 팬츠', '팬츠', '#565656'],
  ]),
  ...group('outer', [
    ['블랙 코트', '코트', '#141414'], ['차콜 코트', '코트', '#444444'],
    ['네이비 패딩', '패딩', '#172449'], ['재킷', '재킷', '#453C33'], ['점퍼', '점퍼', '#343434'],
  ]),
  ...group('midlayer', [['가디건', '가디건', '#797979']]),
  ...group('shoes', [
    ['스니커즈', '스니커즈', '#EEEEEE'], ['로퍼', '로퍼', '#131313'],
    ['검정 부츠', '부츠', '#161616'], ['브라운 부츠', '부츠', '#784E37'],
  ]),
]
const numbers = new Map(wardrobe.map((x, i) => [x.id, i + 1]))
const climates = [
  ['winter', -11], ['winter', 6.7], ['autumn', 13], ['spring', 18], ['summer', 26],
] as const

type Scenario = {
  message: string
  occasion: NonNullable<OutfitRequestPreferences['occasion']>
  required?: string
  exclude?: string[]
  clean?: boolean
  monochrome?: boolean
  comfort?: boolean
}

const scenarios: Scenario[] = [
  { message: '데이트룩 만들어줘', occasion: 'date' },
  { message: '깔끔한 출근룩', occasion: 'work', clean: true },
  { message: '편안한 출근록좀', occasion: 'work', comfort: true },
  { message: '데님 말고 단정한 데이트룩', occasion: 'date', clean: true, exclude: ['진청 데님', '연청 데님'] },
  { message: '블랙 슬랙스로 출근', occasion: 'work', required: '블랙 슬랙스' },
  { message: '미니멀한 무채색 코디', occasion: 'casual', clean: true, monochrome: true },
  { message: '깔끔한 건 말고 주말엔 진청 데님', occasion: 'weekend', required: '진청 데님' },
  { message: '신발은 스니커즈로 고정하고 데이트', occasion: 'date', required: '스니커즈' },
  { message: '부츠 빼고 주말에 편하게', occasion: 'weekend', comfort: true, exclude: ['검정 부츠', '브라운 부츠'] },
  { message: '옥스퍼드 셔츠에 어울리는 출근룩', occasion: 'work', required: '옥스퍼드 셔츠' },
]

function mean(values: number[]) {
  return values.reduce((sum, n) => sum + n, 0) / values.length
}

function evaluate(scenario: Scenario, [season, temperature]: typeof climates[number]) {
  const { message, occasion, required, exclude = [], monochrome = false, comfort = false } = scenario
  const cleanPreferred = prefersCleanStyle(message)
  assert.equal(cleanPreferred, scenario.clean ?? false)
  const request = {
    occasion, cleanPreferred, comfortPreferred: comfort, requiredItemIds: required ? [required] : [],
    excludedItemIds: exclude, strictColorScheme: monochrome,
  }
  const pool = buildOutfitCombinations(wardrobe.filter(x => !exclude.includes(x.id)), season, undefined,
    temperature, monochrome ? 'achromatic' : 'auto', undefined, undefined, undefined, request, true)
  const candidates = preferOccasionCombinations(preferWarmthFits(pool), request, undefined, message)
  const casual = casualOnlyCombinations(candidates, request, message)
  const examples = chatExamples(candidates, numbers, occasion, casual)
  const tips = [
    '상의 앞자락을 살짝 넣어 하의와 경계를 잡아 보세요.',
    '상의는 빼 입고 신발로 무게감을 더해 보세요.',
    '하의 밑단을 접어 신발이 드러나게 입어 보세요.',
    '상의 소매를 걷어 보세요.',
    '상의와 하의를 단정하게 맞추고 신발로 편안한 느낌을 더해요.',
  ]
  // 실사용에서 관찰된 유사 착장 쏠림을 재현한다. 신발만 같거나 상하의 ID가 모두 같은 경우는 피한다.
  const first = candidates[0]
  const similar = candidates.filter(({ items }) =>
    items.some(x => x.category === 'shoes' && !first.items.some(y => x.id === y.id)) &&
    items.some(x => (x.category === 'top' || x.category === 'bottom') && !first.items.some(y => x.id === y.id)) &&
    items.filter(x => first.items.some(y => x.subcategory === y.subcategory)).length >= items.length - 1)
  const near = similar.slice(0, 2).map(x => ({ itemNumbers: x.items.map(item => numbers.get(item.id)!) }))
  const proposed = [examples[0], ...near, ...examples.slice(1)]
  // 옷장에 없는 번호를 섞고 모델이 보낸 순서대로 검증한다.
  const proposals = [{ itemNumbers: [999], tip: tips[0] },
    ...proposed.slice(0, 5).map(({ itemNumbers }, i) => ({ itemNumbers, tip: tips[i] }))]
  const looks = validateChatLooks(proposals, 6, candidates, numbers, [message], request.requiredItemIds, 3, casual)
  assert.equal(looks.length, 3, message + ' ' + temperature)
  assert.equal(new Set(looks.map(x => x.candidateId)).size, 3)
  const selected = looks.map(look => candidates.find(x => x.id === look.candidateId)!)
  for (const { items } of selected) {
    assert.ok(!required || items.some(x => x.id === required))
    assert.ok(!items.some(x => exclude.includes(x.id)))
    assert.ok(!monochrome || items.every(x => /^#(..)\1\1$/i.test(x.colorHex!)))
    assert.ok(temperature < 20 || !items.some(x => x.category === 'outer' || x.category === 'midlayer'))
    assert.ok(temperature >= 9 || items.some(x => x.category === 'outer'))
  }

  // 요청 30점 중 10점은 상황별 선호가 실제로 반영된 비율이다. 날씨는 절대 보온 부족분으로 감점한다.
  const intent = mean(selected.map(({ items }) => {
    const preferred = comfort || occasion === 'weekend' ? /스니커즈|맨투맨|데님|조거/
      : occasion === 'work' ? /셔츠|슬랙스|로퍼|코트/ : /니트|셔츠|데님|재킷|로퍼/
    return items.some(x => preferred.test(x.name)) ? 30 : 20
  }))
  const warmth = mean(selected.map(x => Math.max(0, 20 - x.warmthPenalty * 10)))
  const harmony = mean(selected.map(({ items }) => {
    const scores = items.flatMap((left, i) => items.slice(i + 1).map(right => getColorHarmonyScore(left, right)))
    return 20 * mean(scores) / 6
  }))
  assert.ok(harmony >= 0 && harmony <= 20)
  // 색상만 다른 같은 종류는 한 번만 센다. 각 역할에서 첫 벌을 제외하고 새로 등장한 종류 수를 비교한다.
  const roles = ['top', 'bottom', 'outer', 'shoes'].filter(role => {
    const ids = candidates.flatMap(x => x.items.filter(item => item.category === role).map(item => item.subcategory))
    return new Set(ids).size > 1
  })
  const diversity = 20 * mean(roles.map(role => {
    const kinds = selected.flatMap(x => x.items.filter(item => item.category === role).map(item => item.subcategory))
    return Math.max(0, new Set(kinds).size - 1) / 2
  }))
  const explanation = mean(looks.map(x => !x.tip ? 0 : new Set(x.tip.match(/상의|하의|신발/g)).size >= 2 ? 10 : 5))
  return { intent, warmth, harmony, diversity, explanation, score: intent + warmth + harmony + diversity + explanation }
}

test('모의 채팅 품질 회귀 — 요청 열 가지와 체감 기온 다섯 구간', t => {
  const results = scenarios.flatMap(scenario => climates.map(climate => ({
    message: scenario.message, temperature: climate[1], ...evaluate(scenario, climate),
  })))
  const average = mean(results.map(x => x.score))
  const worst = results.sort((a, b) => a.score - b.score)[0]
  const metrics = ['intent', 'warmth', 'harmony', 'diversity', 'explanation'] as const
  const means = Object.fromEntries(metrics.map(key => [key, mean(results.map(x => x[key]))]))
  t.diagnostic(JSON.stringify({ cases: results.length, average, means, worst }))
  assert.ok(results.length >= 50)
  assert.ok(worst.score >= 80, JSON.stringify(results.filter(x => x.score < 80)))
  assert.ok(average >= 90, String(average))
})

test('작은 옷장은 한 벌만 반환하고 더운 날 필수 코트를 입을 수 없으면 중단한다', () => {
  const small = wardrobe.filter(x => ['골지 니트', '블랙 슬랙스', '블랙 코트'].includes(x.id))
  const request = { requiredItemIds: ['블랙 코트'], excludedItemIds: [], strictColorScheme: false }
  const build = (temperature: number) => buildOutfitCombinations(small, 'winter', undefined, temperature,
    'auto', undefined, undefined, undefined, request, true)
  assert.deepEqual(build(25), [])
  const candidates = build(5)
  const proposal = { itemNumbers: small.map(x => numbers.get(x.id)!), tip: '니트에 코트를 걸쳐 차분한 느낌을 더해요.' }
  assert.equal(validateChatLooks([proposal, proposal], 6, candidates, numbers, ['블랙 코트로 데이트'], request.requiredItemIds, 3).length, 1)
})
