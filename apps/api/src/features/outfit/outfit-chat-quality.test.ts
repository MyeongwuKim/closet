import assert from 'node:assert/strict'
import test from 'node:test'
import { casualOnlyCombinations, chatExamples, preferOccasionCombinations, validateChatLooks } from './outfit-chat-selection.js'
import { chatExplanation } from './outfit-chat-style.js'
import { getChatColor } from './outfit-color-rules.js'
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

// 화면에 표시되는 첫 문장의 목적·스타일·옷의 역할과 뒤 문장의 배색 효과를 따로 채점한다.
function explanationScore(text: string, items: StyleRuleItem[], occasion: string, comfort: boolean) {
  const [why, ...details] = text.split(/(?<=[.?])\s+/)
  if (/보세요|주세요|하세요|앞자락|밑단을|매치했어요$/.test(why)) return 0
  const labels: Record<string, string> = { top: '상의', bottom: '하의', outer: '겉옷', shoes: '신발', midlayer: '중간 옷', dress: '원피스' }
  const mentioned = (item: StyleRuleItem, part: string) => Boolean(item.category && labels[item.category] &&
    (part.includes(labels[item.category]) || (item.subcategory && part.replaceAll(' ', '').includes(item.subcategory.replaceAll(' ', '')))))
  if (/(?:조거|스니커즈|운동화|후드)(?:로|가|를 더해)\s*(?:출근에 필요한 )?격식(?:을|이)\s*(?:살|더|높|갖|올)/.test(why)) return 0
  const roles = new Set(items.filter(x => mentioned(x, why)).map(x => x.category))
  if (roles.size < 2 || !/덜|낮|살|갖|남|누르|더해|더하|살리|살려|줄여|줄이|풀|잡|완화|부드럽|지키|보이|느껴|가볍|가벼|차려|살렸|무겁|무거|주고|주어|줬|받쳐|활동|강조|이어/.test(why)) return 0
  const purpose = occasion === 'date' ? /데이트|만남/ : occasion === 'work' ? /출근|직장|사무실|업무/ : occasion === 'weekend' ? /주말/ : /일상|데일리|캐주얼/
  const fits = purpose.test(why) && (!comfort || /편안|편하|편한|활동|여유|가볍|가벼|격식.*덜/.test(why))
  const mood = /클래식|캐주얼|단정|격식|댄디|미니멀|모던|차분|가볍|가벼|산뜻|편안|부드|깔끔|여유|스포티|경쾌|딱딱|차려|활동|포멀|정장/.test(why)
  const palette = details.join(' ')
  const matches = items.filter(x => {
    const color = getChatColor(x)
    if (!color) return false
    return [x.subcategory, labels[x.category ?? '']].some(kind => kind && palette.includes(color.name + ' ' + kind))
  })
  const effect = /시선|밝|튀지|이어|경계|대비|차분|무거|부드|또렷/.test(palette)
  if (/밝은 블랙|짙은 화이트|어두운 화이트|블랙.{1,10}보다 화이트.{1,10}어둡|화이트.{1,10}보다 블랙.{1,10}밝/.test(palette)) return 0
  return 3 + (fits ? 2 : 0) + (mood ? 2 : 0) + (matches.length >= 2 && effect ? 3 : 0)
}

test('옷 이름 나열과 착용 지시만으로 설명 점수를 얻지 못하고 실제 배색 효과가 있어야 만점이다', () => {
  const pieces = wardrobe.filter(x => ['블랙 코트', '그레이 맨투맨', '진청 데님'].includes(x.id))
  const score = (text: string) => explanationScore(text, pieces, 'date', false)
  assert.equal(score('코트와 데님을 매치했어요.'), 0)
  assert.equal(score('코트 소매를 걷고 데님 밑단을 접어 보세요.'), 0)
  const lead = '코트에 데님을 더해 데이트에 어울리는 가벼운 캐주얼룩으로 골랐어요.'
  assert.equal(score(lead), 7)
  assert.equal(score(lead + ' 그레이 맨투맨보다 밝은 블랙 코트로 시선을 모았어요.'), 0)
  const active = wardrobe.filter(x => ['회색 조거', '스니커즈'].includes(x.id))
  assert.equal(explanationScore('조거와 스니커즈로 격식을 살린 단정한 출근룩이에요.', active, 'work', false), 0)
  assert.equal(score(lead + ' 레드 코트와 화이트 맨투맨의 대비가 또렷해요.'), 7)
  assert.equal(score(lead + ' 블랙 코트 안에 그레이 맨투맨을 받쳐 얼굴 쪽으로 시선이 가게 했어요.'), 10)
})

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
  const purpose = occasion === 'date' ? '데이트' : occasion === 'work' ? '출근' : occasion === 'weekend' ? '주말' : '일상'
  // 모델의 목적 해석은 모의하고, 실제 선택 이후 서버가 같은 조합에서 만든 배색 문장까지 확인한다.
  const tips = [
    `${purpose}에 맞게 상의로 격식을 남기고 하의로 편안한 느낌을 더했어요.`,
    `하의에 신발로 활동적인 느낌을 더해 ${purpose}에 입을 캐주얼룩을 골랐어요.`,
    `${purpose}에는 상의로 단정함을 살리고 신발로 격식을 덜었어요.`,
    `하의와 상의의 분위기를 달리해 ${purpose}에도 편안하게 차려입는 느낌을 살렸어요.`,
    `상의와 신발로 ${purpose}에 어울리는 가벼운 분위기를 살렸어요.`,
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
  const used = new Set<string>()
  const explanation = mean(looks.map(({ tip }, i) => {
    const { items } = selected[i]
    const { summary } = chatExplanation(items, tip, request, message, request.requiredItemIds, used, '')
    return explanationScore(summary, items, occasion, comfort)
  }))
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
