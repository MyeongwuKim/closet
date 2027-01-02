import assert from 'node:assert/strict'
import test from 'node:test'
import { describeOutfitColors, getChatColor, getColorHarmonyScore, getColorMatchEvidence, getColorPaletteKey, getColorSchemeFitScore, createRecentPalettePenalty, recommendOutfitColors, type ColorRuleItem } from './outfit-color-rules.js'

function item(hex: string | null, category: ColorRuleItem['category'] = 'top', name = '블루'): ColorRuleItem {
  return { name, category, colorName: name, colorHex: hex, colorMode: 'solid' }
}

test('선택 화면의 파스텔 톤온톤·톤인톤 예시를 실제 조합으로 인정한다', () => {
  const toneOnTone = [item('#dce9ef'), item('#8caebe', 'bottom'), item('#375e74', 'outer')]
  const toneInTone = [item('#a8b3c5'), item('#b5a4bb', 'bottom', '퍼플'), item('#afba9d', 'outer', '그린')]
  assert.equal(getColorSchemeFitScore(toneOnTone, 'tone-on-tone'), 1)
  assert.equal(getColorSchemeFitScore(toneInTone, 'tone-in-tone'), 1)
  assert.equal(getColorSchemeFitScore(toneInTone, 'achromatic'), 0)
})

test('자연스러운 유채색 배색은 무채색 대비에 밀리지 않고 충돌하는 선명색에는 가산하지 않는다', () => {
  const black = item('#242424')
  const white = item('#F2F1EC', 'bottom')
  const neutralScore = getColorHarmonyScore(black, white)
  for (const [left, right] of [
    [item('#254F82'), item('#82ACE0', 'bottom')],
    [item('#A8B3C5'), item('#B5A4BB', 'bottom')],
    [item('#E43C45'), white],
  ]) assert.ok(getColorHarmonyScore(left, right) >= neutralScore)
  assert.ok(getColorHarmonyScore(item('#0055FF'), item('#DF2B34', 'bottom')) < neutralScore)
})

test('후보 다양성의 색 계열은 실제 단색 HEX만 사용하고 신뢰하기 어려운 색은 제외한다', () => {
  const black = item('#242424')
  const white = item('#F2F1EC', 'bottom')
  const blue = item('#254F82')
  assert.equal(getColorPaletteKey([black, white]), getColorPaletteKey([black]))
  assert.equal(getColorPaletteKey([item('#2B3531')]), getColorPaletteKey([black]))
  assert.notEqual(getColorPaletteKey([black, blue]), getColorPaletteKey([black, white]))
  assert.equal(getColorPaletteKey([black, blue]), getColorPaletteKey([blue, black]))
  assert.equal(getColorPaletteKey([black, item(null)]), null)
  assert.equal(getColorPaletteKey([{ ...blue, colorMode: 'patterned' }]), null)
})

function getRecentPalettePenalty(items: ColorRuleItem[], recent: ColorRuleItem[][]) {
  return createRecentPalettePenalty(recent)(items)
}

test('최근 주요 옷의 배색이 가까울수록 감점하되 같은 기록을 누적하지 않는다', () => {
  const previous = [item('#F6F1EC'), item('#AF9273', 'bottom')]
  const similar = [item('#F3ECE2'), item('#AC8E65', 'bottom')]
  const different = [item('#852D34'), item('#254F82', 'bottom')]
  const score = getRecentPalettePenalty(similar, [previous])
  assert.ok(score > 0 && score < 1.5)
  assert.equal(getRecentPalettePenalty(previous, [previous, previous]), 1.5)
  assert.equal(getRecentPalettePenalty(previous, [different, different, previous]), 0.5)
  assert.equal(getRecentPalettePenalty(previous, [different, different, different, previous]), 0)
  assert.ok(getRecentPalettePenalty(similar, [different, previous]) < score)
  assert.equal(getRecentPalettePenalty(different, [previous]), 0)
  assert.equal(getRecentPalettePenalty(previous, []), 0)
  assert.equal(getRecentPalettePenalty([previous[0]!, different[1]!], [previous]), 0)
})

test('아이템 순서와 신발·액세서리는 배색 반복에 영향이 없고 확인할 수 없는 배색은 건너뛴다', () => {
  const core = [item('#B9C8FA'), item('#343842', 'bottom')]
  const recent = [[...core, item('#FFFFFF', 'shoes')]]
  const penalty = createRecentPalettePenalty(recent)
  assert.equal(penalty(core), 1.5)
  assert.equal(penalty([...core].reverse().concat(item(null, 'accessory'))), 1.5)
  assert.equal(penalty([{ ...core[0]!, colorMode: 'patterned' }, core[1]!]), 0)
  assert.equal(getRecentPalettePenalty([item('#FFFFFF', 'shoes')], recent), 0)
  for (const unknown of [item(null), item('invalid'), { ...item('#B9C8FA'), colorMode: 'patterned' }, { ...item('#B9C8FA'), colorMode: 'multicolor' }]) {
    assert.equal(getRecentPalettePenalty([...core, unknown], recent), 0)
    assert.equal(getRecentPalettePenalty(core, [[...core, unknown]]), 0)
  }
})

test('무채색의 미세한 색조 차이는 허용하고 밝기가 크게 달라진 코디는 구분한다', () => {
  const previous = [[item('#232323', 'dress')]]
  assert.ok(getRecentPalettePenalty([item('#252322', 'dress')], previous) > 1)
  assert.equal(getRecentPalettePenalty([item('#F0F0F0', 'dress')], previous), 0)
})

test('무채색과 같은 색·밝기 단일 조합을 톤온톤이나 톤인톤으로 과장하지 않는다', () => {
  const black = item('#242424', 'top', '블랙')
  const white = item('#F2F1EC', 'bottom', '화이트')
  assert.equal(getColorSchemeFitScore([black, white], 'achromatic'), 1)
  assert.equal(getColorSchemeFitScore([black, white], 'tone-on-tone'), 0)
  assert.equal(getColorSchemeFitScore([item('#254F82'), item('#254F82', 'bottom')], 'tone-on-tone'), 0)
  assert.equal(getColorSchemeFitScore([item('#254F82'), item('#82ACE0', 'bottom')], 'tone-in-tone'), 0)
  assert.notEqual(getColorMatchEvidence([black], item('#C9B28F', 'bottom', '베이지')).relation, 'tone-on-tone')
})

test('색을 모르는 옷과 다색 신발은 실제 색 관계를 확정하지 않는다', () => {
  const black = item('#242424', 'dress', '블랙')
  const patternedShoes = { ...item('#E43C45', 'shoes', '레드'), colorMode: 'patterned' }
  assert.equal(getColorSchemeFitScore([black, patternedShoes], 'accent'), 0)
  assert.equal(getColorSchemeFitScore([black, { ...patternedShoes, colorMode: null }], 'accent'), 0)
  const whitePattern = { ...item('#F2F2F2', 'top', '화이트'), colorMode: 'patterned' }
  assert.equal(getColorSchemeFitScore([whitePattern, item('#242424', 'bottom', '블랙')], 'achromatic'), 0)
  assert.notEqual(getColorMatchEvidence([item(null)], item('#82ACE0', 'bottom')).relation, 'tone-on-tone')
})

test('실제 사진에서 추정한 짙은 빨강도 무채색 받침과의 채도 차이가 크면 포인트다', () => {
  const black = item('#2D2C32', 'bottom', '블랙')
  // 사진 표본과 실제 AI 추정값이 기존 절대 채도 경계 0.13의 양쪽에 있던 회귀 사례다.
  for (const hex of ['#9A3140', '#8B2F36', '#852D34', '#91343B', '#5A1F1F']) {
    const red = item(hex, 'top', '레드')
    assert.equal(getColorSchemeFitScore([black, red], 'accent'), 1, hex)
    assert.equal(getColorMatchEvidence([black], red).relation, 'accent', hex)
    assert.notEqual(getColorMatchEvidence([red], black).relation, 'accent', hex)
  }
})

test('촬영 편차가 있는 어두운 유채색끼리는 톤인톤으로 인정하고 큰 명도·채도 차이는 제외한다', () => {
  const navy = item('#13183A', 'bottom', '네이비')
  assert.equal(getColorSchemeFitScore([item('#7A1717', 'top', '레드'), navy], 'tone-in-tone'), 1)
  assert.equal(getColorMatchEvidence([navy], item('#7A1717', 'top', '레드')).relation, 'tone-in-tone')
  for (const hex of ['#C66A6A', '#B50000']) {
    assert.equal(getColorSchemeFitScore([item(hex, 'top', '레드'), navy], 'tone-in-tone'), 0, hex)
  }
})

test('블루 계열 옷에 브라운 부츠를 더해도 톤인톤으로 판정하지 않는다', () => {
  const hoodie = item('#315970', 'top', '블루')
  const denim = item('#354654', 'bottom', '블루')
  const coat = item('#2E2B2E', 'outer', '차콜')
  const boots = item('#725C3C', 'shoes', '브라운')
  assert.equal(getColorSchemeFitScore([coat, hoodie, denim, boots], 'tone-in-tone'), 0)
  assert.notEqual(getColorMatchEvidence([coat, hoodie, denim], boots).relation, 'tone-in-tone')
})

test('회색에 가까운 잡색은 톤인톤의 두 번째 색으로 쓰지 않고 네이비·올리브는 인정한다', () => {
  const coat = item('#322E31', 'outer', '차콜')
  const navy = item('#202D45')
  const smokyGray = item('#2B3531', 'bottom', '그레이')
  const olive = item('#47482B', 'bottom', '올리브')
  assert.equal(getColorSchemeFitScore([coat, navy, smokyGray], 'tone-in-tone'), 0)
  assert.equal(getColorSchemeFitScore([coat, navy, olive], 'tone-in-tone'), 1)
})

test('같은 색 계열의 신발만으로는 톤온톤을 만들지 않는다', () => {
  assert.equal(getColorSchemeFitScore(
    [item('#242424', 'outer', '차콜'), item('#202D45'), item('#85AEDA', 'shoes')],
    'tone-on-tone',
  ), 0)
})

test('파스텔 하나·선명색 둘·채도 차이가 부족한 두 색은 단일 포인트로 과장하지 않는다', () => {
  const black = item('#242424', 'bottom', '블랙')
  for (const colors of [
    [black, item('#E8BFBF', 'top', '핑크')],
    [item('#0055FF', 'bottom'), item('#DF2B34', 'top', '레드')],
    [item('#697D9B', 'bottom'), item('#8B2F36', 'top', '레드')],
    [item('#8B2F36', 'bottom', '레드'), item('#8B2F36', 'top', '레드')],
    [black, item('#3B2020', 'top', '레드')],
    [black, item('#13183A', 'top', '네이비')],
  ]) assert.equal(getColorSchemeFitScore(colors, 'accent'), 0)
})

test('색 추천은 선택 순서와 무관하고 전체 옷과 실제 HEX를 비교한다', () => {
  const black = item('#242424', 'top', '블랙')
  const blue = item('#0055FF', 'outer', '블루')
  assert.deepEqual(recommendOutfitColors([black, blue], 'bottom'), recommendOutfitColors([blue, black], 'bottom'))
  const pale = recommendOutfitColors([item('#DCE9EF')], 'bottom')
  const vivid = recommendOutfitColors([item('#0033FF')], 'bottom')
  assert.notDeepEqual(pale, vivid)
  assert.ok(pale.some((color) => color.role === 'harmony' && color.reason.includes('톤온톤')))
  assert.ok(recommendOutfitColors([black], 'bottom').some((color) => color.role === 'accent'))
  assert.ok(recommendOutfitColors([black, blue], 'bottom').every((color) => color.role !== 'accent'))
})

test('넓은 색상명이 잘못 저장되어 있어도 실제 HEX로 같은 팔레트를 만든다', () => {
  assert.deepEqual(
    recommendOutfitColors([item('#254F82', 'top', '레드')], 'bottom'),
    recommendOutfitColors([item('#254F82', 'top', '블루')], 'bottom'),
  )
})

test('기존 두 옷의 톤 관계를 무채색 새 후보의 관계로 잘못 설명하지 않는다', () => {
  const toneOnTone = [item('#27394A'), item('#122333', 'bottom', '네이비')]
  const toneInTone = [item('#A8B3C5'), item('#B5A4BB', 'bottom', '퍼플')]
  for (const selected of [toneOnTone, toneInTone]) {
    for (const candidate of [item('#F2F1EC', 'outer', '화이트'), item('#808080', 'outer', '그레이')]) {
      const evidence = getColorMatchEvidence(selected, candidate)
      assert.ok(!['tone-on-tone', 'tone-in-tone'].includes(evidence.relation))
      assert.doesNotMatch(evidence.reason, /톤온톤|톤인톤/)
    }
    const safe = recommendOutfitColors(selected, 'outer').find((color) => color.role === 'safe')!
    assert.doesNotMatch(safe.reason, /톤온톤|톤인톤/)
  }
})

test('낮은 채도의 다크 브라운은 등록 색과 실제 갈색 계열이 일치할 때만 검정과 구분한다', () => {
  const parka = { ...item('#302A28', 'outer', '브라운'), name: '알파인 필드 파카 다크 브라운', colorDetailName: '다크 브라운' }
  assert.equal(getChatColor(parka)?.name, '다크 브라운')
  assert.equal(getChatColor({ ...parka, colorHex: '#242424' })?.name, '블랙')
  assert.equal(getChatColor({ ...parka, colorHex: '#282A30' })?.name, '블랙')
  assert.equal(getChatColor({ ...parka, colorHex: '#B3AEAA' })?.name, '그레이')
  assert.equal(getChatColor({ ...parka, colorMode: 'patterned' }), undefined)
  assert.equal(getChatColor({ ...parka, colorHex: null }), undefined)
})

test('채팅 배색은 실제 단색의 검정·차콜·짙은 갈색을 구별하고 확인되지 않은 색을 생략한다', () => {
  for (const [hex, name] of [['#242424', '블랙'], ['#3A3A3C', '차콜'], ['#2F241F', '브라운'],
    ['#B3AEAA', '그레이'], ['#27394A', '네이비'], ['#E7DDC9', '크림'], ['#FFFFFF', '화이트']]) {
    assert.equal(getChatColor(item(hex, 'top', '레드'))?.name, name)
  }
  for (const colorMode of [null, 'multi', 'patterned']) {
    assert.equal(getChatColor({ ...item('#242424'), colorMode }), undefined)
  }
  assert.equal(getChatColor(item(null)), undefined)
  assert.equal(getChatColor(item('no-hex')), undefined)
})

test('니트와 스커트는 실제 밝기 순서와 비교한 옷만 표시하고 허리선을 추정하지 않는다', () => {
  const top = item('#F6EEDC', 'top', '울리 칼라 니트 아이보리')
  const bottom = item('#353639', 'bottom', '랩 플리츠 스커트 차콜')
  const result = describeOutfitColors([top, bottom])
  assert.equal(result?.summary, '밝은 상의와 짙은 하의의 대비')
  assert.equal(result?.reason, '울리 칼라 니트 아이보리 × 랩 플리츠 스커트 차콜')
  assert.equal(describeOutfitColors([{ ...top, colorHex: bottom.colorHex }, { ...bottom, colorHex: top.colorHex }])?.summary,
    '짙은 상의와 밝은 하의의 대비')
})
