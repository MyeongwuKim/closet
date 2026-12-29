import assert from 'node:assert/strict'
import test from 'node:test'
import type { ClothingCategory, WardrobeItem } from '@closet/types'
import { parseConversationIntent } from '../src/features/plan/utils/conversationIntent'

function item(id: string, category: ClothingCategory, name: string, colorName: string, subcategory: string): WardrobeItem {
  return {
    id, category, name, colorName, subcategory, classificationStatus: 'classified', additionalCategories: [],
    colorHex: '#111111', createdAt: '2026-12-28', seasons: ['winter'], tags: [], wearCount: 0,
  }
}
const coat = item('coat', 'outer', '더플코트', '블랙', '코트')
const jacket = item('jacket', 'midlayer', '울 재킷', '블랙', '재킷')
jacket.additionalCategories.push('outer')
const clothes = [
  coat, jacket,
  item('parka', 'outer', '구스 다운', '차콜', '패딩'),
  item('trench', 'outer', '트렌치코트', '베이지', '코트'),
  item('knit', 'top', '모헤어 풀오버', '그레이', '니트'),
  item('jeans', 'bottom', '진청 스트레이트', '블루', '데님'),
  item('slacks', 'bottom', '세미와이드 팬츠', '블랙', '슬랙스'),
  item('skirt', 'bottom', '데님 스커트', '블루', '스커트'),
  item('denim', 'outer', '데님 재킷', '블루', '재킷'),
]
const parse = (text: string) => parseConversationIntent(text, clothes)

test('검은 아우터와 무채색 조건을 분리하고 아우터로도 지정된 재킷을 함께 찾는다', () => {
  for (const text of ['검은색 아우터로해서 무채색 코디할래', '검은 아우터로 무채색 코디해 줘', '검정외투로무채색코디']) {
    const request = parse(text)
    assert.equal(request.action, 'recommend')
    assert.equal(request.colorScheme, 'achromatic')
    assert.equal(request.garments.length, 1)
    assert.equal(request.garments[0].category, 'outer')
    assert.deepEqual(request.garments[0].itemIds, ['coat', 'jacket'])
  }
})

test('출근과 주말 예시를 구분하고 데님 재킷과 스커트를 청바지로 취급하지 않는다', () => {
  const work = parse('청바지로 단정한 출근룩 추천해 줘')
  assert.equal(work.occasion, 'work')
  assert.deepEqual(work.garments[0].itemIds, ['jeans'])
  const weekend = parse('베이지 코트로 주말 코디 골라 줘')
  assert.equal(weekend.occasion, 'weekend')
  assert.deepEqual(weekend.garments[0].itemIds, ['trench'])
})

test('상품명에 들어 있는 짧은 옷 종류를 중복 추출하지 않고 여러 기준 옷을 찾는다', () => {
  const request = parse('모헤어 풀오버랑 세미와이드 팬츠에 어울리는 코디 추천해 줘')
  assert.deepEqual(request.garments.map(match => match.itemIds), [['knit'], ['slacks']])
  assert.deepEqual(parse('회색 니트에 검정 바지 입을래').garments.map(match => match.itemIds), [['knit'], ['slacks']])
})

test('일치하지 않는 요청은 정확한 후보를 비워 두고 대체 후보를 분리한다', () => {
  const request = parse('검은색 패딩으로 해 줘')
  assert.deepEqual(request.garments[0].itemIds, [])
  assert.deepEqual(request.garments[0].alternativeIds, ['parka'])
  assert.equal(parse('그게 무슨 뜻이야?').action, 'unknown')
  assert.equal(parse('  ').action, 'unknown')
})

test('분류 중이거나 보관한 옷은 이름이 일치해도 노출하지 않는다', () => {
  const request = parseConversationIntent('검은 코트', [
    { ...coat, archivedAt: '2026-10-15' }, { ...coat, classificationStatus: 'pending' },
  ])
  assert.deepEqual(request.garments[0].itemIds, [])
  assert.deepEqual(request.garments[0].alternativeIds, [])
})

test('제외한 옷을 교체 후보에 섞지 않고 교체 대상과 유지 대상을 구별한다', () => {
  for (const text of ['코트 말고 패딩으로', '코트 대신 패딩으로 바꿔 줘']) {
    const request = parse(text)
    assert.equal(request.action, 'replace')
    assert.deepEqual(request.excludedItemIds, ['coat', 'trench'])
    assert.deepEqual(request.garments.map(match => match.itemIds), [['parka']])
  }
  assert.deepEqual(parse('패딩 대신 코트').garments[0].itemIds, ['coat', 'trench'])
  const pants = parse('바지만 바꿔줘')
  assert.equal(pants.action, 'replace')
  assert.deepEqual(pants.garments[0].itemIds, ['jeans', 'slacks'])
  assert.equal(parse('이 니트는 유지해줘').action, 'keep')
  assert.equal(parse('다른 겉옷으로 추천').action, 'replace')
})

test('색감·밝기·스타일 변경, 이전 결과 복원, 날씨 질문은 서로 다른 대화 동작이다', () => {
  assert.equal(parse('좀 더 캐주얼하게').occasion, 'casual')
  assert.equal(parse('너무 어두운데?').brightness, 'lighter')
  assert.equal(parse('더 밝게').action, 'recommend')
  assert.equal(parse('더 어둡게').brightness, 'darker')
  assert.equal(parse('톤온톤으로 부탁해').colorScheme, 'tone-on-tone')
  assert.equal(parse('아까 두 번째가 더 나아').action, 'restore')
  assert.equal(parse('아까 두 번째가 더 나아').restoreIndex, 1)
  assert.equal(parse('3번으로 돌아가자').restoreIndex, 2)
  assert.equal(parse('이전 바지로 복원').action, 'restore')
  assert.equal(parse('내일 입기엔 추울까?').action, 'weather')
  assert.equal(parse('내일 입기엔 추울까?').day, 'tomorrow')
  assert.equal(parse('오늘 날씨에 맞춰 추천해줘').action, 'recommend')
  assert.equal(parse('가을 출근 코디 추천해줘').season, 'autumn')
})

test('검정이 없으면 차콜을 우선 제시하고 사용자가 요청하지 않은 색을 정확한 후보로 보내지 않는다', () => {
  const request = parseConversationIntent('검은 아우터 추천해 줘', [
    item('white', 'outer', '하얀 재킷', '화이트', '재킷'),
    item('charcoal', 'outer', '울 코트', '차콜', '코트'),
  ])
  assert.deepEqual(request.garments[0].itemIds, [])
  assert.equal(request.garments[0].alternativeIds[0], 'charcoal')
})

test('한 번 더 추천과 코디 번호를 구분하고, 색감 표현을 개별 옷으로 나누지 않는다', () => {
  assert.equal(parse('한 번 더 추천해줘').action, 'recommend')
  assert.equal(parse('오늘 날씨로 추천').action, 'recommend')
  const request = parse('블랙 앤 화이트로 한 번 더 추천해줘')
  assert.equal(request.colorScheme, 'achromatic')
  assert.equal(request.garments.length, 0)
  assert.equal(parse('이전 걸로 돌려줘').action, 'restore')
})

test('바지 종류를 더 구체적으로 말한 경우 한 벌만 고른다', () => {
  const request = parse('하의는 청바지로 바꿔줘')
  assert.equal(request.action, 'replace')
  assert.deepEqual(request.garments.map(g => g.itemIds), [['jeans']])
  assert.deepEqual(parse('데님 팬츠로 코디 3가지 추천해줘').garments.map(g => g.itemIds), [['jeans']])
  assert.equal(parse('데님 팬츠로 코디 3가지 추천해줘').action, 'recommend')
})

test('부위 뒤에 붙는 색을 구체적인 옷에 연결하고 이너와 같은 단어 조각은 구별한다', () => {
  assert.deepEqual(parse('이너는 회색 니트로 해줘').garments.map(group => group.itemIds), [['knit']])
  assert.deepEqual(parse('코트는 회색 니트와 입을래').garments.map(group => group.itemIds), [['coat', 'trench'], ['knit']])
  assert.deepEqual(parse('디자이너랑 만나는 날 입을 옷').garments, [])
  assert.equal(parse('여행지에서 지낼 때 입을 옷').day, undefined)
})

test('거절한 색이나 옷은 대체 제안에서도 제외한다', () => {
  const request = parse('블랙 말고 빨간 아우터로 추천해줘')
  assert.ok(request.excludedItemIds.includes('coat'))
  assert.deepEqual(request.garments[0].itemIds, [])
  assert.ok(request.garments[0].alternativeIds.length)
  assert.ok(request.garments[0].alternativeIds.every(id => !request.excludedItemIds.includes(id)))
})

test('색만 지정하면 종류를 정하지 않고 남성적인 분위기를 상황과 독립적으로 읽는다', () => {
  const request = parse('검정색으로 해서 남성적 코디해줘')
  assert.equal(request.action, 'recommend')
  assert.equal(request.preferredColor, '검정색')
  assert.equal(request.mood, 'masculine')
  assert.deepEqual(request.garments, [])
  assert.equal(parse('매니시한 느낌으로').action, 'recommend')
  assert.equal(parse('매니쉬한 출근룩').mood, 'masculine')
  assert.equal(parse('매니쉬한 출근룩').occasion, 'work')
  assert.equal(parse('검정색 코트로 남성적으로').preferredColor, undefined)
})

test('일정과 입을 옷을 분리하고 나중에 지정한 약속을 우선한다', () => {
  assert.equal(parse('출근룩만들어줘').occasion, 'work')
  assert.equal(parse('회사에 입고 갈 옷 골라줘').occasion, 'work')
  const date = parse('검정색아우터로 기반 데이트룩 만들어줘')
  assert.equal(date.occasion, 'date')
  assert.deepEqual(date.garments.map(group => group.itemIds), [['coat', 'jacket']])
  assert.equal(parse('주말에 편하게 데이트할 건데').occasion, 'date')
  assert.equal(parse('소개팅인데 단정하게').occasion, 'date')
  assert.equal(parse('데이트룩 말고 출근룩으로').occasion, 'work')
  assert.equal(parse('출근룩 말고 데이트룩으로').occasion, 'date')
})

test('편안함은 착용 목적과 따로 읽고 캐주얼이나 불편하다는 단어만으로 가정하지 않는다', () => {
  for (const message of ['편안한 출근룩', '편한옷으로 출근할래', '회사에 편안하게 입고 가고 싶어', '출근길에 많이 걸어', '출근할 때 움직이기 좋은 코디']) {
    const intent = parse(message)
    assert.equal(intent.occasion, 'work', message)
    assert.equal(intent.comfortPreferred, true, message)
  }
  assert.equal(parse('편하게 데이트').occasion, 'date')
  assert.equal(parse('편하게 데이트').comfortPreferred, true)
  assert.equal(parse('캐주얼 출근룩').comfortPreferred, undefined)
  assert.equal(parse('불편한 코트 말고').comfortPreferred, undefined)
  assert.equal(parse('편한 룩 말고 격식 있게').comfortPreferred, false)
})

test('편안함을 취소한 요청은 같은 문장에 출근이나 코디가 있어도 해제한다', () => {
  for (const message of ['편안한 코디 말고 포멀하게', '편한 출근룩 말고 정장으로', '편한 게 아니라 단정하게']) {
    assert.equal(parse(message).comfortPreferred, false, message)
  }
  assert.equal(parse('편한 출근룩 말고 편하게 데이트할 옷').comfortPreferred, true)
})
