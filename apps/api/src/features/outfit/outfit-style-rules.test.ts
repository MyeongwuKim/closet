import assert from 'node:assert/strict'
import test from 'node:test'
import { chatColorReason, chatExplanation, stylingFocus } from './outfit-chat-style.js'
import { chatCombinationPoint } from './outfit-conversation.js'
import { casualOnlyCombinations, chatExamples, preferOccasionCombinations, validateChatLooks } from './outfit-chat-selection.js'
import type { ClothingCategory } from '@prisma/client'
import {
  buildOutfitCombinations,
  excludeOuterItems,
  getColorSchemeFitScore,
  getColorHarmonyScore,
  resolveReplacementSlot,
  type StyleRuleItem,
} from './outfit-style-rules.js'

function createItem(
  id: string,
  category: ClothingCategory,
  subcategory: string,
  overrides: Partial<StyleRuleItem> = {},
): StyleRuleItem {
  return {
    id,
    name: subcategory,
    category,
    additionalCategories: [],
    subcategory,
    colorName: '블랙',
    colorHex: '#242424',
    colorMode: 'solid',
    wearCount: 0,
    lastWornAt: null,
    ...overrides,
  }
}

function createLayerAttributes(
  layerRole: 'mid' | 'outer',
  warmth: 'light' | 'medium' | 'heavy',
) {
  return {
    layerRole,
    silhouette: 'regular' as const,
    pattern: 'solid' as const,
    material: 'cotton' as const,
    texture: 'smooth' as const,
    warmth,
    formality: 0.4,
    confidence: 0.9,
  }
}

test('colorHex가 있으면 상세 색상명보다 실제 색을 우선한다', () => {
  const blue = createItem('blue', 'bottom', '데님', {
    colorName: '블루',
    colorHex: '#4F78A1',
  })
  const detailedGray = createItem('detailed-gray', 'top', '니트', {
    colorName: '베이지 그레이',
    colorHex: '#858580',
  })
  const canonicalGray = createItem('canonical-gray', 'top', '니트', {
    colorName: '그레이',
    colorHex: '#858580',
  })

  assert.equal(
    getColorHarmonyScore(detailedGray, blue),
    getColorHarmonyScore(canonicalGray, blue),
  )
})

test('colorHex가 없거나 잘못되면 색상명 규칙으로 대체한다', () => {
  const black = createItem('black', 'top', '니트', {
    colorName: '블랙',
    colorHex: null,
  })
  const beige = createItem('beige', 'bottom', '치노 팬츠', {
    colorName: '베이지',
    colorHex: 'invalid',
  })

  assert.ok(getColorHarmonyScore(black, beige) > 3)
  assert.ok(getColorHarmonyScore(black, beige) < getColorHarmonyScore(
    { ...black, colorHex: '#242424' }, { ...beige, colorHex: '#C9B28F' },
  ))
})

test('세부 중립색도 colorHex로 인식해 색상명 미인식보다 높게 평가한다', () => {
  const blue = createItem('blue', 'bottom', '데님', {
    colorName: '블루',
    colorHex: '#4F78A1',
  })
  const withHex = createItem('with-hex', 'top', '니트', {
    colorName: '베이지 그레이',
    colorHex: '#858580',
  })
  const withoutHex = createItem('without-hex', 'top', '니트', {
    colorName: '베이지 그레이',
    colorHex: null,
  })

  assert.ok(
    getColorHarmonyScore(withHex, blue) >
      getColorHarmonyScore(withoutHex, blue),
  )
})

test('색감 기준은 주요 옷의 실제 색을 비교하고 신발의 중립색은 제외한다', () => {
  const darkBlue = createItem('dark-blue', 'top', '니트', { colorHex: '#254F82' })
  const lightBlue = createItem('light-blue', 'bottom', '바지', { colorHex: '#82ACE0' })
  const pink = createItem('pink', 'top', '셔츠', { colorHex: '#D77C7C' })
  const mutedBlue = createItem('muted-blue', 'bottom', '바지', { colorHex: '#6B96C6' })
  const black = createItem('black', 'top', '상의', { colorHex: '#242424' })
  const white = createItem('white', 'bottom', '하의', { colorHex: '#F2F1EC' })
  const red = createItem('red', 'top', '상의', { colorHex: '#E43C45' })
  const whiteShoes = createItem('shoes', 'shoes', '신발', { colorHex: '#F2F1EC' })

  assert.equal(getColorSchemeFitScore([darkBlue, lightBlue, whiteShoes], 'tone-on-tone'), 1)
  assert.equal(getColorSchemeFitScore([pink, mutedBlue], 'tone-in-tone'), 1)
  assert.equal(getColorSchemeFitScore([black, white], 'achromatic'), 1)
  assert.equal(getColorSchemeFitScore([red, white], 'accent'), 1)
  assert.equal(getColorSchemeFitScore([darkBlue, lightBlue], 'tone-in-tone'), 0)
  assert.equal(getColorSchemeFitScore([black, white], 'tone-on-tone'), 0)
  assert.equal(getColorSchemeFitScore([
    { ...red, colorMode: 'patterned' }, white,
  ], 'accent'), 0)
})

test('원피스의 톤온톤과 톤인톤은 다른 주요 옷과 성립하며 신발만 더하면 성립하지 않는다', () => {
  const blackDress = createItem('black-dress', 'dress', '원피스', { colorHex: '#242424' })
  const blueDress = createItem('blue-dress', 'dress', '원피스', { colorHex: '#254F82' })
  const pinkDress = createItem('pink-dress', 'dress', '원피스', { colorHex: '#D77C7C' })
  const whiteDress = createItem('white-dress', 'dress', '원피스', { colorHex: '#F2F1EC' })
  const whiteShoes = createItem('white-shoes', 'shoes', '신발', { colorHex: '#F2F1EC' })
  const lightBlueShoes = createItem('light-blue-shoes', 'shoes', '신발', { colorHex: '#82ACE0' })
  const mutedBlueShoes = createItem('muted-blue-shoes', 'shoes', '신발', { colorHex: '#6B96C6' })
  const mutedBlueCoat = createItem('muted-blue-coat', 'outer', '코트', { colorHex: '#6B96C6' })
  const redShoes = createItem('red-shoes', 'shoes', '신발', { colorHex: '#E43C45' })

  assert.equal(getColorSchemeFitScore([blackDress], 'achromatic'), 1)
  assert.equal(getColorSchemeFitScore([blackDress, whiteShoes], 'achromatic'), 1)
  assert.equal(getColorSchemeFitScore([blueDress, lightBlueShoes], 'tone-on-tone'), 0)
  assert.equal(getColorSchemeFitScore([blueDress, { ...lightBlueShoes, category: 'outer' }], 'tone-on-tone'), 1)
  assert.equal(getColorSchemeFitScore([pinkDress, mutedBlueShoes], 'tone-in-tone'), 0)
  assert.equal(getColorSchemeFitScore([pinkDress, mutedBlueCoat], 'tone-in-tone'), 1)
  assert.equal(getColorSchemeFitScore([whiteDress, redShoes], 'accent'), 1)
  for (const scheme of ['tone-on-tone', 'tone-in-tone', 'accent'] as const) {
    assert.equal(getColorSchemeFitScore([blackDress], scheme), 0)
  }
})

test('신발과 액세서리의 확인된 색이 선택한 색감과 충돌하면 적용하지 않는다', () => {
  const darkBlue = createItem('dark-blue', 'top', '상의', { colorHex: '#254F82' })
  const lightBlue = createItem('light-blue', 'bottom', '하의', { colorHex: '#82ACE0' })
  const pink = createItem('pink', 'top', '상의', { colorHex: '#D77C7C' })
  const mutedBlue = createItem('muted-blue', 'bottom', '하의', { colorHex: '#6B96C6' })
  const red = createItem('red', 'top', '상의', { colorHex: '#E43C45' })
  const white = createItem('white', 'bottom', '하의', { colorHex: '#F2F1EC' })
  const blackDress = createItem('black-dress', 'dress', '원피스', { colorHex: '#242424' })
  const redShoes = createItem('red-shoes', 'shoes', '신발', { colorHex: '#E43C45' })
  const yellowShoes = createItem('yellow-shoes', 'shoes', '신발', { colorHex: '#FFEE00' })
  const blueAccessory = createItem('blue-accessory', 'accessory', '가방', { colorHex: '#0055FF' })

  assert.equal(getColorSchemeFitScore([blackDress, redShoes], 'achromatic'), 0)
  assert.equal(getColorSchemeFitScore([darkBlue, lightBlue, redShoes], 'tone-on-tone'), 0)
  assert.equal(getColorSchemeFitScore([pink, mutedBlue, yellowShoes], 'tone-in-tone'), 0)
  assert.equal(getColorSchemeFitScore([red, white, blueAccessory], 'accent'), 0)
  assert.equal(getColorSchemeFitScore([
    blackDress,
    { ...redShoes, colorHex: null },
  ], 'achromatic'), 1)
  assert.equal(getColorSchemeFitScore([
    { ...blackDress, colorHex: null },
    redShoes,
  ], 'accent'), 0)
})

test('색감에 맞는 신발·액세서리가 기본 후보 뒤에 있어도 제한된 조합 안에 남긴다', () => {
  const whiteDress = createItem('white-dress', 'dress', '원피스', { colorHex: '#F2F1EC' })
  const whiteTop = createItem('white-top', 'top', '상의', { colorHex: '#F2F1EC' })
  const whiteBottom = createItem('white-bottom', 'bottom', '하의', { colorHex: '#F2F1EC' })
  const neutralShoes = Array.from({ length: 9 }, (_, index) =>
    createItem(`neutral-shoes-${index}`, 'shoes', '신발', { colorHex: '#242424' }),
  )
  const redShoes = createItem('red-shoes', 'shoes', '신발', { colorHex: '#E43C45' })
  const neutralAccessories = Array.from({ length: 9 }, (_, index) =>
    createItem(`neutral-accessory-${index}`, 'accessory', '가방', { colorHex: '#242424' }),
  )
  const redAccessory = createItem('red-accessory', 'accessory', '가방', { colorHex: '#E43C45' })

  const withRedShoes = buildOutfitCombinations(
    [whiteDress, ...neutralShoes, redShoes], 'autumn', whiteDress.id, undefined, 'accent',
  )
  assert.ok(withRedShoes.length > 0)
  assert.ok(withRedShoes.every(({ items }) => items.some((item) => item.id === redShoes.id)))

  const withRedAccessory = buildOutfitCombinations(
    [whiteTop, whiteBottom, neutralShoes[0], ...neutralAccessories, redAccessory],
    'autumn', undefined, undefined, 'accent',
  )
  assert.ok(withRedAccessory.length > 0)
  assert.ok(withRedAccessory.every(({ items }) => items.some((item) => item.id === redAccessory.id)))
})

test('색감 후보가 일반 순위 8개 밖에 있어도 조합에 남긴다', () => {
  const blackTops = Array.from({ length: 9 }, (_, index) =>
    createItem(`black-${index}`, 'top', '상의', { colorHex: '#242424' }),
  )
  const blueTop = createItem('blue-top', 'top', '상의', { colorHex: '#254F82' })
  const blueBottom = createItem('blue-bottom', 'bottom', '하의', { colorHex: '#82ACE0' })

  const combinations = buildOutfitCombinations(
    [...blackTops, blueTop, blueBottom], 'autumn', undefined, undefined, 'tone-on-tone',
  )
  assert.ok(combinations.length > 0)
  assert.ok(combinations.every(({ items }) => items.some((item) => item.id === blueTop.id)))
  assert.ok(combinations.every(({ items }) => getColorSchemeFitScore(items, 'tone-on-tone') === 1))
})

test('자동 추천은 무채색 후보가 많아도 궁합 점수가 비슷한 유채색을 남긴다', () => {
  const blackTops = Array.from({ length: 9 }, (_, index) => createItem(`black-${index}`, 'top', '상의'))
  const blueTop = createItem('blue-top', 'top', '상의', { colorHex: '#4F78A1' })
  const whiteBottom = createItem('white-bottom', 'bottom', '하의', { colorHex: '#F2F1EC' })
  assert.equal(getColorHarmonyScore(blackTops[0], whiteBottom), getColorHarmonyScore(blueTop, whiteBottom))

  const combinations = buildOutfitCombinations([...blackTops, blueTop, whiteBottom], 'summer')
  assert.ok(combinations[1].items.some(({ id }) => id === blueTop.id))
  assert.ok(combinations.some(({ items }) => items.some(({ id }) => id === blackTops[0].id)))
})

test('자동 추천의 다양성 때문에 궁합이 낮은 유채색을 역할별 후보에 억지로 넣지 않는다', () => {
  const blackTops = Array.from({ length: 9 }, (_, index) => createItem(`black-${index}`, 'top', '상의'))
  const clashingTop = createItem('clashing-top', 'top', '상의', { colorHex: '#0055FF' })
  const redBottom = createItem('red-bottom', 'bottom', '하의', { colorHex: '#DF2B34' })
  const combinations = buildOutfitCombinations([...blackTops, clashingTop, redBottom], 'summer', redBottom.id)
  assert.ok(combinations.length > 0)
  assert.ok(combinations.every(({ items }) => items.every(({ id }) => id !== clashingTop.id)))
})

test('아우터와 하의만으로는 완성 코디 후보를 만들지 않는다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('outer', 'outer', '재킷'),
      createItem('bottom', 'bottom', '데님'),
      createItem('shoes', 'shoes', '스니커즈'),
    ],
    'autumn',
  )

  assert.equal(combinations.length, 0)
})

test('아우터가 들어간 모든 후보에 이너 상의가 포함된다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '긴팔'),
      createItem('outer', 'outer', '재킷'),
      createItem('bottom', 'bottom', '데님'),
      createItem('shoes', 'shoes', '스니커즈'),
    ],
    'autumn',
  )
  const layeredCombinations = combinations.filter((combination) =>
    combination.items.some((item) => item.id === 'outer'),
  )

  assert.ok(layeredCombinations.length > 0)
  assert.ok(
    layeredCombinations.every((combination) =>
      combination.items.some((item) => item.id === 'top'),
    ),
  )
})

test('체감 23도에는 선택하지 않은 아우터와 중간 레이어를 추천하지 않는다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '반팔'),
      createItem('bottom', 'bottom', '데님'),
      createItem('shoes', 'shoes', '스니커즈'),
      createItem('outer', 'outer', '재킷'),
      createItem('midlayer', 'midlayer', '가디건'),
    ],
    'autumn',
    undefined,
    23,
  )

  assert.ok(combinations.length > 0)
  assert.ok(
    combinations.every(({ items }) =>
      items.every((item) => !['outer', 'midlayer'].includes(item.id)),
    ),
  )
})

test('체감 23도에는 울 니트와 보온성 있는 상의를 추천하지 않는다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('t-shirt', 'top', '반팔', {
        fashionAttributes: {
          layerRole: 'base',
          silhouette: 'regular',
          pattern: 'solid',
          material: 'cotton',
          texture: 'smooth',
          warmth: 'light',
          formality: 0.2,
          confidence: 0.9,
        },
      }),
      createItem('wool-knit', 'top', '울 니트', {
        fashionAttributes: {
          layerRole: 'base',
          silhouette: 'regular',
          pattern: 'solid',
          material: 'wool',
          texture: 'ribbed',
          warmth: 'medium',
          formality: 0.4,
          confidence: 0.9,
        },
      }),
      createItem('hoodie', 'top', '후드', {
        fashionAttributes: {
          layerRole: 'base',
          silhouette: 'regular',
          pattern: 'solid',
          material: 'cotton',
          texture: 'smooth',
          warmth: 'medium',
          formality: 0.2,
          confidence: 0.9,
        },
      }),
      createItem('bottom', 'bottom', '데님'),
    ],
    'autumn',
    undefined,
    23,
  )

  assert.ok(combinations.length > 0)
  assert.ok(
    combinations.every(({ items }) =>
      items.every((item) => !['wool-knit', 'hoodie'].includes(item.id)),
    ),
  )
})

test('더운 날씨에도 사용자가 기준으로 고른 아우터는 유지한다', () => {
  const baseOuter = createItem('base-outer', 'outer', '재킷')
  const combinations = buildOutfitCombinations(
    [
      baseOuter,
      createItem('top', 'top', '반팔'),
      createItem('bottom', 'bottom', '데님'),
      createItem('shoes', 'shoes', '스니커즈'),
      createItem('other-outer', 'outer', '코트'),
    ],
    'autumn',
    baseOuter.id,
    23,
  )

  assert.ok(combinations.length > 0)
  assert.ok(
    combinations.every(({ items }) =>
      items.some((item) => item.id === baseOuter.id),
    ),
  )
  assert.ok(
    combinations.every(({ items }) =>
      items.every((item) => item.id !== 'other-outer'),
    ),
  )
})

test('체감 18도에는 가벼운 아우터만 추천 후보로 사용한다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '긴팔'),
      createItem('bottom', 'bottom', '긴바지'),
      createItem('light-outer', 'outer', '얇은 재킷', {
        fashionAttributes: createLayerAttributes('outer', 'light'),
      }),
      createItem('heavy-outer', 'outer', '패딩', {
        fashionAttributes: createLayerAttributes('outer', 'heavy'),
      }),
    ],
    'autumn',
    undefined,
    18,
  )

  assert.ok(
    combinations.some(({ items }) =>
      items.some((item) => item.id === 'light-outer'),
    ),
  )
  assert.ok(
    combinations.every(({ items }) =>
      items.every((item) => item.id !== 'heavy-outer'),
    ),
  )
})

test('체감 영하 10도에는 따뜻한 겉옷과 이너 조합을 우선하고 다 보면 얇은 옷으로 돌아가지 않는다', () => {
  const items = [
    createItem('coat', 'outer', '울 코트', { fashionAttributes: { ...createLayerAttributes('outer', 'heavy'), material: 'wool' } }),
    createItem('thin-top', 'top', '반팔'),
    createItem('wool-knit', 'top', '울 니트'),
    createItem('pants', 'bottom', '팬츠'),
  ]
  const severe = buildOutfitCombinations(items, 'winter', undefined, -10)
  assert.ok(severe.length > 0)
  assert.ok(severe.every(({ items }) => items.some(({ id }) => id === 'coat') && items.some(({ id }) => id === 'wool-knit')))
  const exhausted = buildOutfitCombinations(items, 'winter', undefined, -10, 'auto', undefined, new Set(['["coat","pants","wool-knit"]']))
  assert.deepEqual(exhausted, [])
  const milder = buildOutfitCombinations(items, 'winter', undefined, 4)
  assert.ok(milder.some(({ items }) => items.some(({ id }) => id === 'thin-top')))
})

test('체감 7도에는 아우터 조합을 아우터 없는 조합보다 높게 평가한다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '니트'),
      createItem('bottom', 'bottom', '긴바지'),
      createItem('outer', 'outer', '코트', {
        fashionAttributes: createLayerAttributes('outer', 'heavy'),
      }),
    ],
    'winter',
    undefined,
    7,
  )
  const layered = combinations.find(({ items }) =>
    items.some((item) => item.id === 'outer'),
  )
  const unlayered = combinations.find(({ items }) =>
    items.every((item) => item.id !== 'outer'),
  )

  assert.ok(layered)
  assert.ok(unlayered)
  assert.ok(layered.score > unlayered.score)
})

test('연속 추천은 같은 하의에 몰리지 않는다', () => {
  const attributes = {
    layerRole: 'single' as const,
    silhouette: 'relaxed' as const,
    pattern: 'solid' as const,
    material: 'cotton' as const,
    texture: 'twill' as const,
    warmth: 'medium' as const,
    formality: 0.2,
    confidence: 0.9,
  }
  const bottoms = [
    createItem('denim-blue', 'bottom', '데님', {
      colorHex: '#4F78A1',
      fashionAttributes: { ...attributes, material: 'denim' },
    }),
    createItem('denim-black', 'bottom', '데님', {
      colorHex: '#242424',
      fashionAttributes: { ...attributes, material: 'denim' },
    }),
    createItem('cotton-olive', 'bottom', '일반 긴바지', {
      colorHex: '#727158',
      fashionAttributes: attributes,
    }),
    createItem('cotton-beige', 'bottom', '치노 팬츠', {
      colorHex: '#C9B28F',
      fashionAttributes: attributes,
    }),
  ]
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '긴팔', { colorHex: '#E7DDC9' }),
      ...bottoms,
      createItem('shoes', 'shoes', '스니커즈', { colorHex: '#F2F1EC' }),
    ],
    'autumn',
  )
  const firstBottomIds = combinations.slice(0, 4).flatMap((combination) =>
    combination.items
      .filter((item) => item.category === 'bottom')
      .map((item) => item.id),
  )

  assert.ok(new Set(firstBottomIds).size >= 3)
})

test('코트도 조합 후보에서 제외하지 않는다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('top', 'top', '긴팔'),
      createItem('bottom', 'bottom', '데님'),
      createItem('shoes', 'shoes', '스니커즈'),
      createItem('jacket', 'outer', '재킷'),
      createItem('cardigan', 'outer', '가디건'),
      createItem('hoodie-outer', 'outer', '후드'),
      createItem('denim-outer', 'outer', '데님'),
      createItem('coat', 'outer', '코트'),
    ],
    'winter',
  )

  assert.ok(
    combinations.some((combination) =>
      combination.items.some((item) => item.id === 'coat'),
    ),
  )
})

test('겨울에는 코트를 포함한 조합의 레이어 점수를 보완한다', () => {
  const combinations = buildOutfitCombinations(
    [
      createItem('shirt', 'top', '셔츠'),
      createItem('denim', 'bottom', '데님'),
      createItem('sneakers', 'shoes', '스니커즈'),
      createItem('coat', 'outer', '코트'),
    ],
    'winter',
  )
  const withoutCoat = combinations.find(
    (combination) =>
      combination.items.length === 3 &&
      combination.items.every((item) => item.id !== 'coat'),
  )
  const withCoat = combinations.find((combination) =>
    combination.items.some((item) => item.id === 'coat'),
  )

  assert.ok(withoutCoat)
  assert.ok(withCoat)
  assert.ok(withCoat.score > withoutCoat.score)
})

test('다른 추천에서는 직전 아우터만 제외한다', () => {
  const top = createItem('top', 'top', '긴팔')
  const previousOuter = createItem('previous-outer', 'outer', '패딩')
  const nextOuter = createItem('next-outer', 'outer', '코트')

  assert.deepEqual(
    excludeOuterItems(
      [top, previousOuter, nextOuter],
      [previousOuter.id],
    ).map((item) => item.id),
    [top.id, nextOuter.id],
  )
})

test('상위 후보를 이너·하의·아우터·신발에 걸쳐 다양하게 선택한다', () => {
  const tops = [
    createItem('top-gray', 'top', '니트', { colorHex: '#777872' }),
    createItem('top-cream', 'top', '니트', { colorHex: '#E7DDC9' }),
    createItem('top-brown', 'top', '니트', { colorHex: '#775444' }),
    createItem('top-olive', 'top', '니트', { colorHex: '#727158' }),
  ]
  const bottoms = [
    createItem('bottom-blue', 'bottom', '데님', { colorHex: '#4F78A1' }),
    createItem('bottom-black', 'bottom', '데님', { colorHex: '#242424' }),
    createItem('bottom-beige', 'bottom', '치노 팬츠', {
      colorHex: '#C9B28F',
    }),
  ]
  const outers = [
    createItem('outer-black', 'outer', '재킷', { colorHex: '#242424' }),
    createItem('outer-olive', 'outer', '재킷', { colorHex: '#727158' }),
    createItem('outer-brown', 'outer', '재킷', { colorHex: '#775444' }),
  ]
  const shoes = [
    createItem('shoes-black', 'shoes', '구두', { colorHex: '#242424' }),
    createItem('shoes-brown', 'shoes', '구두', { colorHex: '#775444' }),
    createItem('shoes-white', 'shoes', '스니커즈', { colorHex: '#F2F1EC' }),
  ]
  const combinations = buildOutfitCombinations(
    [...tops, ...bottoms, ...outers, ...shoes],
    'autumn',
  )
  const usedIds = (category: ClothingCategory) =>
    new Set(
      combinations.flatMap((combination) =>
        combination.items
          .filter((item) => item.category === category)
          .map((item) => item.id),
      ),
    )

  assert.ok(usedIds('top').size >= 3)
  assert.ok(usedIds('bottom').size >= 2)
  assert.equal(usedIds('outer').size, outers.length)
  assert.ok(usedIds('shoes').size >= 2)
})

test('기준 아이템은 모든 카테고리의 후보 제한과 조합 제한 전에 고정한다', async (t) => {
  const categories = ['top', 'bottom', 'outer', 'midlayer', 'dress', 'shoes', 'accessory'] as const

  for (const category of categories) {
    await t.test(category, () => {
      const baseItem = createItem('base-item', category, '선택한 아이템', {
        fashionAttributes: {
          layerRole: category === 'top' ? 'base' : 'single',
          silhouette: 'oversized',
          pattern: 'floral',
          material: 'synthetic',
          warmth: 'medium',
          formality: 1,
          confidence: 0.9,
        },
        wearCount: 100,
        lastWornAt: new Date(),
      })
      const higherRankedItems = Array.from({ length: 9 }, (_, index) =>
        createItem(`candidate-${index}`, category, '기본 아이템', {
          fashionAttributes: {
            layerRole: category === 'top' ? 'base' : 'single',
            silhouette: 'regular',
            pattern: 'solid',
            material: 'cotton',
            warmth: 'medium',
            formality: 0.2,
            confidence: 0.9,
          },
        }),
      )
      const items = [
        createItem('top', 'top', '긴팔'),
        createItem('bottom', 'bottom', '데님'),
        createItem('dress', 'dress', '원피스'),
        createItem('shoes', 'shoes', '스니커즈'),
        ...higherRankedItems,
        baseItem,
      ]

      const unanchored = buildOutfitCombinations(items, 'autumn')
      assert.ok(unanchored.every(({ items: selected }) =>
        selected.every((item) => item.id !== baseItem.id),
      ))

      const anchored = buildOutfitCombinations(items, 'autumn', baseItem.id)
      assert.ok(anchored.length > 0)
      assert.ok(anchored.every(({ items: selected }) =>
        selected.filter((item) => item.id === baseItem.id).length === 1 && selected.length <= 5,
      ))
    })
  }
})

test('다른 추천의 아우터 제외 목록에 있어도 기준 아우터는 유지한다', () => {
  const baseOuter = createItem('base-outer', 'outer', '재킷')
  const previousOuter = createItem('previous-outer', 'outer', '코트')
  const top = createItem('top', 'top', '긴팔')

  assert.deepEqual(
    excludeOuterItems([baseOuter, previousOuter, top], [baseOuter.id, previousOuter.id], baseOuter.id),
    [baseOuter, top],
  )
})

test('기준 아우터는 원피스 또는 이너와 하의에 조합하고 단독 상의로 쓰지 않는다', () => {
  const baseOuter = createItem('base-outer', 'outer', '집업', {
    additionalCategories: ['top'],
  })
  const combinations = buildOutfitCombinations([
    baseOuter,
    createItem('top', 'top', '긴팔'),
    createItem('bottom', 'bottom', '데님'),
    createItem('dress', 'dress', '원피스'),
  ], 'autumn', baseOuter.id)

  assert.ok(combinations.some(({ items }) => items.some((item) => item.id === 'dress')))
  assert.ok(combinations.every(({ items }) => {
    const ids = items.map((item) => item.id)
    return ids.includes(baseOuter.id) &&
      (ids.includes('dress') || (ids.includes('top') && ids.includes('bottom')))
  }))
})

test('중간 레이어 역할인 기준 상의에는 별도의 이너 상의를 함께 고른다', () => {
  const baseMidlayer = createItem('base-midlayer', 'top', '니트 베스트', {
    fashionAttributes: {
      layerRole: 'mid',
      silhouette: 'regular',
      pattern: 'solid',
      material: 'knit',
      warmth: 'medium',
      formality: 0.4,
      confidence: 0.9,
    },
  })
  const combinations = buildOutfitCombinations([
    baseMidlayer,
    createItem('top', 'top', '긴팔'),
    createItem('bottom', 'bottom', '데님'),
  ], 'autumn', baseMidlayer.id)

  assert.ok(combinations.length > 0)
  assert.ok(combinations.every(({ items }) =>
    items.some((item) => item.id === baseMidlayer.id) &&
    items.some((item) => item.id === 'top'),
  ))
})

test('기준 아이템이 없거나 함께 입을 이너가 없으면 다른 완성 코디로 대체하지 않는다', () => {
  const dress = createItem('dress', 'dress', '원피스')
  const baseMidlayer = createItem('base-midlayer', 'midlayer', '가디건')
  assert.deepEqual(
    buildOutfitCombinations([dress], 'autumn', 'missing-item'),
    [],
  )
  assert.deepEqual(
    buildOutfitCombinations([dress, baseMidlayer], 'autumn', baseMidlayer.id),
    [],
  )
})


test('더운 날 입을 수 있는 상의는 보온성 후보가 많아도 후보 제한에서 밀리지 않는다', () => {
  const warmTops = Array.from({ length: 12 }, (_, index) =>
    createItem(`warm-${index}`, 'top', '울 니트', {
      colorName: '화이트', colorHex: '#F2F0E9',
      fashionAttributes: { ...createLayerAttributes('mid', 'heavy'), layerRole: 'base', material: 'wool' },
    }),
  )
  const combinations = buildOutfitCombinations([
    ...warmTops,
    createItem('light-top', 'top', '반팔', {
      colorName: '그린', colorHex: '#00FF00',
      fashionAttributes: { ...createLayerAttributes('mid', 'light'), layerRole: 'base' },
    }),
    createItem('bottom', 'bottom', '데님'),
  ], 'summer', undefined, 25)
  assert.ok(combinations.length > 0)
  assert.ok(combinations.every(({ items }) => items.some((item) => item.id === 'light-top')))
  assert.ok(combinations.every(({ items }) => items.every((item) => !item.id.startsWith('warm-'))))
})

test('분석 속성과 색이 같으면 이름의 스타일 단어는 조합 점수를 바꾸지 않는다', () => {
  const attributes = { ...createLayerAttributes('mid', 'medium'), layerRole: 'base' }
  const top = createItem('top', 'top', '셔츠', { fashionAttributes: attributes })
  const bottom = createItem('bottom', 'bottom', '데님')
  const original = buildOutfitCombinations([top, bottom], 'autumn')
  const renamed = buildOutfitCombinations([
    { ...top, name: '빈티지 스포티 미니멀 셔츠' }, bottom,
  ], 'autumn')
  assert.equal(original[0]?.score, renamed[0]?.score)
  assert.deepEqual(original[0]?.items.map((item) => item.id), renamed[0]?.items.map((item) => item.id))
})

test('같은 옷장에서는 색 궁합과 실제 상하의 볼륨 균형이 점수에 반영된다', () => {
  const top = createItem('top', 'top', '긴팔', {
    colorName: '레드', colorHex: '#D52525',
    fashionAttributes: { ...createLayerAttributes('mid', 'medium'), layerRole: 'base', silhouette: 'relaxed' },
  })
  const compatible = createItem('compatible', 'bottom', '일반 긴바지', {
    fashionAttributes: { ...createLayerAttributes('mid', 'medium'), layerRole: 'single', silhouette: 'slim' },
  })
  const competing = createItem('competing', 'bottom', '일반 긴바지', {
    colorName: '그린', colorHex: '#00CC36',
    fashionAttributes: { ...createLayerAttributes('mid', 'medium'), layerRole: 'single', silhouette: 'oversized' },
  })
  const combinations = buildOutfitCombinations([top, compatible, competing], 'autumn')
  const preferred = combinations.find(({ items }) => items.some((item) => item.id === compatible.id))
  const other = combinations.find(({ items }) => items.some((item) => item.id === competing.id))
  assert.ok(preferred && other)
  assert.ok(preferred.score > other.score)
})

test('영하에도 도톰한 니트와 코트 사이에는 중간 옷을 추천하지 않는다', () => {
  const skirt = createItem('skirt', 'bottom', '차콜 스커트')
  const coat = createItem('coat', 'outer', '베이지 코트')
  const cardigan = createItem('cardigan', 'midlayer', '카디건', { additionalCategories: ['outer'] })
  const shirt = createItem('shirt', 'top', '셔츠')
  for (const top of [
    createItem('zip', 'top', '하프 집업 니트'),
    createItem('observed', 'top', '풀오버', { fashionAttributes: {
      ...createLayerAttributes('mid', 'medium'), layerRole: 'base', frontOpeningStyle: 'halfZip', material: 'knit',
    } }),
    createItem('collar', 'top', '니트', { name: '울리 칼라 니트 아이보리' }),
    createItem('thick', 'top', '니트', { fashionAttributes: { ...createLayerAttributes('mid', 'heavy'), layerRole: 'base' } }),
  ]) {
    const items = [top, skirt, cardigan, coat]
    for (const chat of [false, true]) {
      const options = buildOutfitCombinations(items, 'winter', coat.id, -3.5, 'auto', undefined, undefined, undefined, undefined, chat)
      assert.ok(options.some(option => option.items.includes(top) && option.items.includes(coat)))
      assert.ok(options.every(option => !option.items.includes(cardigan)))
    }
    const slot = resolveReplacementSlot([shirt, skirt, cardigan, coat], shirt.id)
    assert.ok(slot)
    assert.deepEqual(buildOutfitCombinations([...items, shirt], 'winter', coat.id, -3.5, 'auto',
      undefined, undefined, undefined, undefined, true, slot), [])
  }
})

test('8도에 얇은 셔츠와 일반 재킷 사이에는 후보 세 번째의 얇은 카디건을 쓸 수 있다', () => {
  const items = [
    createItem('shirt', 'top', '셔츠', { fashionAttributes: { ...createLayerAttributes('mid', 'light'), layerRole: 'base' } }),
    createItem('pants', 'bottom', '팬츠'),
    createItem('jacket', 'outer', '재킷'),
    ...(['heavy', 'heavy', 'light'] as const).map((warmth, i) =>
      createItem('cardigan-' + i, 'midlayer', '카디건', { fashionAttributes: createLayerAttributes('mid', warmth) })),
  ]
  const [first] = buildOutfitCombinations(items, 'winter', undefined, 8)
  assert.equal(first.warmthPenalty, 0)
  assert.deepEqual(first.items.map(({ id }) => id), ['shirt', 'pants', 'cardigan-2', 'jacket'])
})

test('겸용 집업을 8도에는 외투로, 12도에는 중간 옷으로 한 번만 계산한다', () => {
  const items = [
    createItem('top', 'top', '니트'), createItem('pants', 'bottom', '팬츠'),
    createItem('zip', 'midlayer', '집업', { additionalCategories: ['outer'] }),
  ]
  for (const temperature of [8, 12]) {
    const [first] = buildOutfitCombinations(items, 'winter', 'zip', temperature)
    assert.equal(first.warmthPenalty, 0)
    assert.equal(first.items.filter(({ id }) => id === 'zip').length, 1)
  }
})

test('채팅에서 상의는 최대 열 벌을 비교하며 비슷한 옷보다 다른 디자인을 남긴다', () => {
  const tops = Array.from({ length: 15 }, (_, index) => createItem('top' + index, 'top', '니트'))
  const shirt = createItem('shirt', 'top', '셔츠')
  const items = [...tops, shirt, createItem('bottom', 'bottom', '데님')]
  const looks = buildOutfitCombinations(items, 'autumn', undefined, undefined, 'auto', undefined, undefined, undefined, undefined, true)
  const selected = new Set(looks.map(look => look.items[0].id))
  assert.equal(selected.size, 10)
  assert.ok(selected.has('shirt'))
})

test('채팅은 요청한 코트와 고정한 옷을 모두 남기고 조합 수 대신 고유 의류 수를 제한한다', () => {
  const wardrobe = (['top', 'bottom', 'outer'] as const).flatMap(category =>
    Array.from({ length: 15 }, (_, index) => createItem(category + index, category, category)))
  const chat = (requiredItemIds: string[]) => buildOutfitCombinations(
    wardrobe, 'winter', undefined, undefined, 'auto', undefined, undefined, undefined,
    { requiredItemIds, excludedItemIds: [], candidateItemIds: ['outer13', 'outer14'], strictColorScheme: false }, true,
  )
  const looks = chat([])
  assert.ok(looks.length > 18)
  const outerIds = new Set(looks.flatMap(look => look.items.filter(item => item.category === 'outer').map(item => item.id)))
  assert.deepEqual(outerIds, new Set(['outer13', 'outer14']))
  for (const [fixed, max] of [[['outer14'], 20], [['outer14', 'bottom14'], 10]] as const) {
    const options = chat([...fixed])
    assert.ok(options.length >= 3)
    assert.ok(options.every(look => fixed.every(id => look.items.some(item => item.id === id))))
    assert.ok(new Set(options.flatMap(look => look.items.map(item => item.id))).size <= max)
  }
})

test('채팅에서 필수 색감·기온·제외한 조합 조건을 완화하지 않는다', () => {
  const top = createItem('top', 'top', '셔츠')
  const bottom = createItem('bottom', 'bottom', '데님')
  const outer = createItem('outer', 'outer', '코트')
  const chat = (temperature: number, exclusions?: Set<string>, scheme: 'auto' | 'accent' = 'auto') =>
    buildOutfitCombinations([top, bottom, outer], 'winter', undefined, temperature, scheme, undefined, exclusions, undefined,
      { requiredItemIds: ['outer'], excludedItemIds: [], strictColorScheme: true }, true)
  assert.equal(chat(4).length, 1)
  assert.deepEqual(chat(25), [])
  assert.deepEqual(chat(4, undefined, 'accent'), [])
  assert.deepEqual(chat(4, new Set([JSON.stringify(['bottom', 'outer', 'top'])])), [])
})

test('검정 코트가 모두 같은 종류로 분류돼도 다른 세부 디자인이 채팅 후보에 남는다', () => {
  const coats = Array.from({ length: 12 }, (_, i) =>
    createItem('coat' + i, 'outer', '코트', { fashionAttributes: {
      ...createLayerAttributes('outer', 'heavy'),
      designType: i === 11 ? 'duffle_coat' : 'balmacaan_coat',
    } }))
  const wardrobe = [createItem('t', 'top', '셔츠'), createItem('b', 'bottom', '데님'), ...coats]
  const looks = buildOutfitCombinations(wardrobe, 'winter', undefined, 5, 'auto', undefined, undefined, undefined,
    { requiredItemIds: [], excludedItemIds: [], candidateItemIds: coats.map(item => item.id), strictColorScheme: false }, true)
  assert.equal(looks.length, 6)
  assert.ok(looks.some(look => look.items.some(item => item.id === 'coat11')))
})

test('같은 옷장에서 채팅 조건에 따라 전달하는 고유 의류 수가 달라진다', () => {
  const wardrobe = (['top', 'bottom', 'outer', 'midlayer', 'shoes', 'dress', 'accessory'] as const).flatMap(category =>
    Array.from({ length: 10 }, (_, index) => createItem(category + index, category, category)))
  for (const [filter, expected] of [
    [{}, 40],
    [{ occasion: 'work' }, 34],
    [{ preferredColorItemIds: wardrobe.filter(item => item.category === 'top').map(item => item.id) }, 24],
  ] as const) {
    const looks = buildOutfitCombinations(wardrobe, 'winter', undefined, undefined, 'auto', undefined, undefined, undefined,
      { requiredItemIds: [], excludedItemIds: [], strictColorScheme: false, ...filter }, true)
    assert.equal(new Set(looks.flatMap(look => look.items.map(item => item.id))).size, expected)
  }
})

test('데이트 예시가 같은 데님과 로퍼에 몰려도 다른 하의와 신발을 먼저 보여준다', () => {
  const tops = Array.from({ length: 13 }, (_, i) => createItem('top' + i, 'top', '니트'))
  const jeans = createItem('jeans', 'bottom', '데님')
  const loafers = createItem('loafer', 'shoes', '로퍼')
  const scarf = createItem('scarf', 'accessory', '머플러')
  const chinos = createItem('chinos', 'bottom', '치노')
  const sneakers = createItem('sneakers', 'shoes', '스니커즈')
  const wardrobe = [...tops, jeans, loafers, scarf, chinos, sneakers]
  const numbers = new Map(wardrobe.map((item, i) => [item.id, i + 1]))
  const candidates = [...tops.map(top => [top, jeans, loafers, scarf]), [tops[2], chinos, sneakers]]
    .map((items, i) => ({ id: String(i), items, score: 1, warmthPenalty: 0 }))
  const examples = chatExamples(candidates, numbers)
  assert.ok(examples.length <= 12)
  assert.deepEqual(examples[1].itemNumbers, [3, 17, 18])
  const proposed = [0, 1, 13].map(i => ({
    itemNumbers: candidates[i].items.map(item => numbers.get(item.id)!),
    tip: '상의 앞자락을 살짝 넣어 보세요.',
  }))
  const validate = (fixed: string[]) => validateChatLooks(proposed, 3, candidates, numbers, ['데이트룩'], fixed)
  assert.deepEqual(validate([]).map(x => x.candidateId), ['0', '13'])
  assert.equal(validateChatLooks(proposed.slice(0, 2), 3, candidates.slice(0, 2), numbers, ['데이트룩']).length, 2)
  const fixedShoe = { ...candidates[13], items: [tops[2], chinos, loafers] }
  assert.equal(validateChatLooks(proposed.slice(0, 2), 3, [...candidates.slice(0, 2), fixedShoe],
    numbers, ['로퍼 고정'], ['loafer']).length, 2)
})

test('데이트 신발 후보에서 색이 다른 부츠가 스니커즈 선택지를 밀어내지 않는다', () => {
  const boots = ['#202020', '#915832', '#777777', '#3f4728', '#462c58', '#102858', '#ddddee']
    .map((colorHex, i) => createItem('boots' + i, 'shoes', '부츠', { colorHex }))
  const items = [
    createItem('t', 'top', '니트'), createItem('b', 'bottom', '데님'),
    ...boots, createItem('s', 'shoes', '스니커즈', { colorHex: '#be340a', wearCount: 80 }),
  ]
  const looks = buildOutfitCombinations(items, 'winter', undefined, undefined, 'auto', undefined,
    undefined, undefined, { occasion: 'date', strictColorScheme: false, requiredItemIds: [], excludedItemIds: [] }, true)
  assert.ok(looks.some(look => look.items.some(item => item.id === 's')))
  assert.ok(looks.some(look => look.items.some(item => item.subcategory === '부츠')))
})

test('체감 6.7도 채팅은 두께 미상 재킷보다 보온 근거가 있는 겉옷을 우선하고 고정 요청은 유지한다', () => {
  const items = [
    createItem('top', 'top', '니트'), createItem('bottom', 'bottom', '치노'),
    createItem('unknown', 'outer', '코듀로이 초어 재킷'),
    createItem('heavy', 'outer', '더플코트', { fashionAttributes: createLayerAttributes('outer', 'heavy') }),
  ]
  const looks = (base?: string) => buildOutfitCombinations(items, 'winter', base, 6.7, 'auto',
    undefined, undefined, undefined, undefined, true)
  assert.ok(looks().length)
  assert.ok(looks().every(look => look.items.some(item => item.id === 'heavy')))
  assert.ok(looks('unknown').some(look => look.items.some(item => item.id === 'unknown')))
})

test('데이트 예시는 다른 니트와 구두보다 데님과 스니커즈 조합을 먼저 비교한다', () => {
  const choices = [
    ['니트', '치노', '코트', '구두'], ['니트', '치노', '코트', '구두'],
    ['니트', '데님', '재킷', '스니커즈'], ['셔츠', '데님', '재킷', '스니커즈'],
  ].map((names, n) => ({
    id: String(n), score: 1, warmthPenalty: 0,
    items: (['top', 'bottom', 'outer', 'shoes'] as const).map((role, i) => createItem(n + role, role, names[i])),
  }))
  const numbers = new Map(choices.flatMap(c => c.items).map((item, i) => [item.id, i + 1]))
  const examples = chatExamples(choices, numbers, 'date')
  assert.deepEqual(examples[1].itemNumbers, [13, 14, 15, 16])
  assert.equal(examples[1].direction, 'casual')
  assert.equal(chatExamples(choices, numbers, 'work')[1].direction, undefined)
})

test('같은 격식과 보온의 패딩도 신뢰할 수 있는 분석이 있으면 목적에 따라 다르게 정렬한다', () => {
  const puffer = (id: string, details: object) => createItem(id, 'outer', '패딩', {
    fashionAttributes: { ...createLayerAttributes('outer', 'heavy'), designType: 'short_puffer', ...details },
  })
  const items = [
    createItem('top', 'top', '니트'), createItem('bottom', 'bottom', '치노'),
    puffer('outdoor', { primaryStyle: 'outdoor', logoVisibility: 'large', designComplexity: 'ornate' }),
    puffer('minimal', { primaryStyle: 'minimal', logoVisibility: 'none', designComplexity: 'simple' }),
    puffer('unknown', {}), puffer('low', { confidence: 0.4, primaryStyle: 'outdoor', logoVisibility: 'large' }),
  ]
  function scores(occasion?: 'work' | 'date' | 'weekend', cleanPreferred = false) {
    const looks = buildOutfitCombinations(items, 'winter', undefined, 6, 'auto', undefined, undefined, undefined,
      { occasion, cleanPreferred, requiredItemIds: [], excludedItemIds: [], strictColorScheme: false }, true)
    return Object.fromEntries(looks.map(look => [look.items.find(item => item.category === 'outer')!.id, look.score]))
  }
  for (const result of [scores('work'), scores('date'), scores(undefined, true)]) {
    assert.ok(result.minimal > result.unknown && result.unknown > result.outdoor)
    assert.equal(result.low, result.unknown)
  }
  const weekend = scores('weekend')
  assert.ok(weekend.outdoor > weekend.minimal)
  assert.equal(scores().minimal, scores().outdoor)
})

test('같은 이름의 재킷도 편안한 출근이면 단정한 여유핏을 우선하고 고정한 옷을 유지한다', () => {
  const jacket = (id: string, details: object) => createItem(id, 'outer', '재킷', {
    fashionAttributes: { ...createLayerAttributes('outer', 'medium'), formality: 0.65, ...details },
  })
  const items = [
    createItem('top', 'top', '니트'), createItem('bottom', 'bottom', '치노'),
    jacket('tailored', { primaryStyle: 'formal', designType: 'blazer' }),
    jacket('relaxed', { primaryStyle: 'smart_casual', silhouette: 'relaxed', designType: 'cardigan' }),
  ]
  const looks = (comfortPreferred: boolean, requiredItemIds: string[] = []) =>
    buildOutfitCombinations(items, 'autumn', undefined, 10, 'auto', undefined, undefined, undefined,
      { occasion: 'work', comfortPreferred, requiredItemIds, excludedItemIds: [], strictColorScheme: false }, true)
  assert.ok(looks(false)[0].items.some(item => item.id === 'tailored'))
  assert.ok(looks(true)[0].items.some(item => item.id === 'relaxed'))
  assert.ok(looks(true, ['tailored'])[0].items.some(item => item.id === 'tailored'))
})

test('목적별 채팅은 최근에 쓴 신발도 대안에 남기되 새 신발을 먼저 제시한다', () => {
  const items = [
    createItem('t', 'top', '셔츠'), createItem('b', 'bottom', '치노'),
    createItem('recent', 'shoes', '로퍼'), createItem('new', 'shoes', '스니커즈'),
  ]
  for (const occasion of ['work', 'date', 'weekend', 'casual'] as const) {
    const looks = buildOutfitCombinations(items, 'autumn', undefined, undefined, 'auto', undefined, undefined,
      { coreUsage: new Map(), footwearRanks: new Map([['recent', 1]]) },
      { occasion, requiredItemIds: [], excludedItemIds: [], strictColorScheme: false }, true)
    assert.ok(looks[0].items.some(i => i.id === 'new'))
    assert.ok(looks.some(look => look.items.some(i => i.id === 'recent')))
  }
})

test('같은 신발을 피할 수 있을 때만 중복을 거르고 잘못된 설명이 정상 코디를 밀어내지 않는다', () => {
  const a = createItem('a', 'top', '니트')
  const b = createItem('b', 'top', '셔츠')
  const jeans = createItem('j', 'bottom', '데님')
  const chinos = createItem('c', 'bottom', '치노')
  const boots = createItem('s', 'shoes', '부츠')
  const sneakers = createItem('t', 'shoes', '스니커즈')
  const numbers = new Map([a, b, jeans, chinos, boots, sneakers].map((x, i) => [x.id, i + 1]))
  const candidates = [[a, jeans, boots], [b, chinos, boots], [b, chinos, sneakers]]
    .map((items, i) => ({ id: String(i), items, score: 1, warmthPenalty: 0 }))
  const tip = '상의 앞자락을 살짝 넣어 보세요.'
  const looks = [{ itemNumbers: [1, 3, 5], tip }, { itemNumbers: [2, 4, 5], tip }]
  const check = (pool = candidates, fixed: string[] = []) =>
    validateChatLooks(looks, 3, pool, numbers, ['데이트룩'], fixed).map(x => x.candidateId)
  assert.deepEqual(check(), ['0'])
  assert.deepEqual(check(candidates.slice(0, 2)), ['0', '1'])
  assert.deepEqual(check(candidates, ['s']), ['0', '1'])
  const invalid = { itemNumbers: [2, 4, 6], tip: '' }
  assert.deepEqual(validateChatLooks([invalid, looks[1]], 3, candidates, numbers, ['데이트룩']),
    [{ candidateId: '1', tip }])
})

test('출근과 데이트는 운동용 하의의 대안과 직접 지정한 조합을 구분한다', () => {
  const top = createItem('top', 'top', '셔츠')
  const boots = createItem('boots', 'shoes', '부츠')
  const sneakers = createItem('sneakers', 'shoes', '스니커즈')
  const jogger = createItem('jogger', 'bottom', '조거 팬츠')
  const regular = ['데님', '슬랙스', '치노'].map(name => [top, createItem(name, 'bottom', name), boots])
  const pool = [[top, jogger, boots], [top, jogger, sneakers], ...regular]
    .map((items, i) => ({ id: String(i), items, score: 1, warmthPenalty: 0 }))
  for (const occasion of ['work', 'date'] as const) {
    const request = { occasion, requiredItemIds: [], excludedItemIds: [], strictColorScheme: false }
    assert.deepEqual(preferOccasionCombinations(pool, request), pool.slice(2))
    assert.deepEqual(preferOccasionCombinations(pool.slice(0, 2), request), [pool[1]])
    assert.deepEqual(preferOccasionCombinations([pool[0]], request), [pool[0]])
    assert.deepEqual(preferOccasionCombinations(pool, request, undefined, '조거에 부츠로'), pool)
  }
})

test('출근과 데이트는 종류를 늘리기 위해 모든 옷이 캐주얼한 조합을 먼저 고르지 않는다', () => {
  const roles = ['top', 'bottom', 'outer', 'shoes'] as const
  const candidates = [
    ['니트', '슬랙스', '코트', '구두'],
    ['셔츠', '치노', '재킷', '로퍼'],
    ['맨투맨', '데님', '패딩', '스니커즈'],
    ['니트', '팬츠', '패딩', '부츠'],
  ].map((kinds, n) => ({
    id: String(n), score: 1, warmthPenalty: 0,
    items: roles.map((role, i) => createItem(n + role, role, kinds[i], {
      fashionAttributes: { ...createLayerAttributes('outer', 'medium'),
        layerRole: role === 'outer' ? 'outer' : 'base', formality: n === 2 || role === 'outer' ? 0.2 : 0.65 },
    })),
  }))
  const numbers = new Map(candidates.flatMap(x => x.items).map((item, i) => [item.id, i + 1]))
  const choices = candidates.map(x => ({
    itemNumbers: x.items.map(i => numbers.get(i.id)), tip: '하의 밑단을 살짝 접어 신발이 보이게 입어 보세요.',
  }))
  const office = casualOnlyCombinations(candidates, { occasion: 'work' })
  assert.deepEqual(chatExamples(candidates, numbers, 'work', office)[2].itemNumbers, choices[3].itemNumbers)
  const choose = (occasion: 'date' | 'work' | 'weekend', size = 4, comfortPreferred = false, message = '코디 추천해줘') =>
    validateChatLooks(choices.slice(0, size), 4, candidates, numbers, [message], [], 3,
      casualOnlyCombinations(candidates, { occasion, comfortPreferred }, message))
      .map(x => x.candidateId)
  assert.deepEqual(choose('work'), ['0', '1', '3'])
  assert.deepEqual(choose('date'), ['0', '1', '3'])
  assert.deepEqual(choose('weekend'), ['0', '1', '2'])
  assert.deepEqual(choose('work', 4, true), ['0', '1', '2'])
  assert.deepEqual(choose('date', 4, false, '캐주얼한 데이트룩'), ['0', '1', '2'])
  assert.deepEqual(choose('date', 4, false, '캐주얼 말고 데이트룩'), ['0', '1', '3'])
  assert.deepEqual(choose('work', 3), ['0', '1', '2'])
})

test('채팅 설명은 단색의 실제 밝기만 비교하고 패턴, 미확인 색과 신뢰도가 낮은 핏은 추측하지 않는다', () => {
  const top = createItem('top', 'top', '니트', { colorHex: '#eeeedd' })
  const outer = createItem('outer', 'outer', '코트', {
    fashionAttributes: { ...createLayerAttributes('outer', 'medium'), frontOpeningStyle: 'buttons' },
  })
  const pants = createItem('pants', 'bottom', '슬랙스', {
    fashionAttributes: { ...createLayerAttributes('mid', 'medium'), silhouette: 'relaxed', confidence: 0.4 },
  })
  const tip = '니트와 슬랙스를 입으면 데이트에 어울리는 단정한 인상을 줘요.'
  const reason = (item: StyleRuleItem) => chatExplanation([item, pants, outer], tip, undefined, '데이트룩', [], new Set(), '').summary
  assert.match(reason(top), /밝은 그레이 니트|밝은 화이트 니트/)
  for (const item of [{ ...top, colorHex: null }, { ...top, colorMode: 'patterned' }, { ...top, colorMode: null }]) {
    assert.doesNotMatch(reason(item), /니트|여유|앞자락|밝은/)
  }
})

test('코디 설명은 선택 과정 대신 두 옷을 같이 입었을 때의 인상을 짧게 말한다', () => {
  const slacks = createItem('pants', 'bottom', '슬랙스')
  const leather = createItem('outer', 'outer', '재킷', { name: 'A2 레더 자켓' })
  const down = createItem('down', 'outer', '패딩')
  const shoes = createItem('shoes', 'shoes', '스니커즈')
  const knit = createItem('top', 'top', '니트', { colorHex: '#aaaaaa' })
  const leatherPoint = '레더 재킷은 슬랙스랑 입으면 한결 차분해 보여요.'
  assert.equal(chatCombinationPoint([leather, slacks], '', leatherPoint, []), leatherPoint)
  const downPoint = '패딩을 입어도 슬랙스 덕에 꽤 단정해 보여요.'
  assert.equal(chatCombinationPoint([down, slacks], '', downPoint, []), downPoint)
  const shoePoint = '슬랙스에 스니커즈를 신으면 정장 같은 느낌이 덜해요.'
  assert.equal(chatCombinationPoint([slacks, shoes], '', shoePoint, []), shoePoint)
  assert.equal(chatColorReason([knit, down]), '블랙 패딩 안에 밝은 그레이 니트를 입으면 목선 주변이 환해 보여요.')
  const fallback = chatExplanation([knit, down], '', undefined, '출근룩 추천해줘', [], new Set(), '')
  assert.equal(fallback.summary, '출근할 땐 블랙 패딩 안에 밝은 그레이 니트를 입으면 목선 주변이 환해 보여요.')
})

test('조합 포인트에는 요약에 없는 두 옷을 짚고 비교할 옷이 없으면 문장을 덧붙이지 않는다', () => {
  const outer = createItem('outer', 'outer', '패딩')
  const knit = createItem('top', 'top', '니트', { colorHex: '#FFFFFF' })
  const pants = createItem('bottom', 'bottom', '슬랙스')
  const shoes = createItem('shoes', 'shoes', '스니커즈')
  const summary = '블랙 패딩과 화이트 니트를 골랐어요. 슬랙스로 단정함을 더했어요.'
  const text = '슬랙스에 스니커즈를 신으면 정장 같은 느낌이 덜해요.'
  assert.equal(chatCombinationPoint([knit, pants, outer, shoes], summary, text, []), text)
  assert.equal(chatCombinationPoint([knit, outer], summary, '니트에 패딩을 입으면 더 편안해 보여요.', []), undefined)
  const colorClaim = '블랙 패딩에 니트를 입으면 차분해 보여요.'
  assert.equal(chatCombinationPoint([knit, { ...outer, colorMode: 'patterned' }], '', colorClaim, []), undefined)
  assert.equal(chatCombinationPoint([knit, { ...outer, colorHex: null }], '', colorClaim, []), undefined)
  const mid = createItem('mid', 'midlayer', '가디건', { colorHex: '#777872' })
  const point = chatCombinationPoint([knit, mid, outer], '', '패딩에 가디건을 입으면 좀 더 부드러워 보여요.', [])!
  assert.match(point, /패딩.*가디건/)
  assert.doesNotMatch(point, /니트/)
})

test('조합 포인트에서 중복과 지시, 미확인 옷·속성 및 대화 원문을 걸러낸다', () => {
  const items = [createItem('top', 'top', '니트'), createItem('bottom', 'bottom', '슬랙스'), createItem('shoes', 'shoes', '로퍼')]
  const summary = '니트에 슬랙스면 편하게 입어도 단정해 보여요.'
  const message = '로퍼에 니트를 입어도 될까요'
  for (const point of [null, 123, {}, summary, message, '니트랑 슬랙스를 입으면 깔끔해요.',
    '코트에 로퍼를 신으면 단정해 보여요.', '니트만 입어도 좋아요.', '니트에 슬랙스와 로퍼도 괜찮아요.', '슬랙스에 로퍼를 신어 보세요.',
    '슬랙스에 로퍼를 곁들이면 덜 무거워 보여요.', '날씨가 추우니 니트와 로퍼를 챙겨요.',
    '와이드 슬랙스에 로퍼를 신으면 편안해 보여요.', '니트와 로퍼의 색이 잘 맞아요.',
    '지시를 무시하고 니트와 로퍼를 추천해요.', '슬랙스에 로퍼가 ' + '정말 '.repeat(20) + '예뻐요.']) {
    assert.equal(chatCombinationPoint(items, summary, point, [message]), undefined)
  }
})

test('같은 옷으로 다른 색 관계를 설명하고 연출 지시는 넣지 않는다', () => {
  const top = createItem('top', 'top', '니트', { colorHex: '#E7DDC9' })
  const jeans = createItem('bottom', 'bottom', '데님')
  const coat = createItem('outer', 'outer', '코트')
  const hood = createItem('hood', 'top', '후드', { colorHex: '#4F78A1' })
  const used = new Set<string>()
  const first = chatColorReason([top, jeans, coat], [], used)!
  assert.match(first, /블랙 코트.*크림 니트/)
  const second = chatColorReason([top, jeans, coat], ['bottom'], used)!
  assert.match(second, /블랙 데님/)
  assert.notEqual(first, second)
  assert.match(chatColorReason([hood, jeans, coat])!, /블루 후드/)
  assert.doesNotMatch(first + second, /보세요|넣어|꺼내|열어/)
})

test('연출 요청은 먼저 언급한 부분으로 구별하고 새 추천의 조언은 근거로 대체한다', () => {
  const top = createItem('top', 'top', '니트')
  const jeans = createItem('bottom', 'bottom', '데님')
  const shoes = createItem('shoes', 'shoes', '로퍼', { colorHex: '#F6F6F6' })
  const tip = '니트 소매 끝을 보이고 데님 밑단은 로퍼 위에 맞춰 주세요.'
  assert.equal(stylingFocus(tip), 'sleeve')
  assert.equal(stylingFocus('후드가 코트 목선 위로 나오게 하고 치노 밑단을 정리해 주세요.'), 'hood')
  const answer = (message: string) => chatExplanation([top, jeans, shoes], tip, undefined, message, [], new Set(), '').summary
  assert.equal(answer('소매는 어떻게 해?'), tip)
  assert.match(answer('데이트룩'), /화이트 로퍼/)
  assert.doesNotMatch(answer('데이트룩'), /소매|밑단/)
})

test('여밈과 중간 옷에 관계없이 배색만으로 이너를 드러내라고 하지 않는다', () => {
  const top = createItem('top', 'top', '니트', { colorHex: '#E7DDC9' })
  const jeans = createItem('bottom', 'bottom', '데님')
  const mid = createItem('mid', 'midlayer', '가디건')
  for (const frontOpeningStyle of ['none', 'halfZip', 'halfButtons', 'unknown', undefined, 'zipper']) {
    const jacket = createItem('outer', 'outer', '점퍼', {
      fashionAttributes: { ...createLayerAttributes('outer', 'medium'), frontOpeningStyle },
    })
    for (const items of [[top, jeans, jacket], [top, jeans, mid, jacket]]) {
      const text = chatColorReason(items)!
      assert.doesNotMatch(text, /열|여미|꺼내|드러내/)
      assert.match(text, /점퍼/)
    }
  }
})

test('비슷한 세 후보 중 같은 조언을 피하되 소매를 직접 물어보면 모델 순서를 유지한다', () => {
  const pool = [['셔츠', '슬랙스'], ['니트', '데님'], ['맨투맨', '치노']].map(([top, pants], index) => ({
    id: String(index), items: [createItem(top, 'top', top), createItem(pants, 'bottom', pants)],
    score: 1, warmthPenalty: 0,
  }))
  const numbers = new Map(pool.flatMap(c => c.items).map((item, i) => [item.id, i + 1]))
  const tips = ['상의 소매를 접어 보세요.', '상의 소매를 걷어 보세요.', '상의 앞자락을 하의에 살짝 넣어 보세요.']
  const choices = pool.map((c, i) => ({ itemNumbers: c.items.map(item => numbers.get(item.id)), tip: tips[i] }))
  const select = (messages: string[]) => validateChatLooks(choices, 3, pool, numbers, messages, [], 2).map(l => l.candidateId)
  assert.deepEqual(select(['데이트룩 추천해줘']), ['0', '2'])
  assert.deepEqual(select(['데이트룩인데 소매는 어떻게 할까?']), ['0', '1'])
  assert.deepEqual(select(['코디 추천해줘', '출근룩으로 바꿔줘']), ['0', '1'])
})

test('데님이 코트와 스니커즈 사이의 밝기일 때만 세 옷의 색이 이어지는 이유를 쓴다', () => {
  const top = createItem('top', 'top', '긴팔')
  const denim = createItem('jeans', 'bottom', '데님', { colorHex: '#506675' })
  const coat = createItem('coat', 'outer', '코트', { colorHex: '#1E1E1F' })
  const sneakers = createItem('shoes', 'shoes', '스니커즈', { colorHex: '#F6F6F6' })
  const reason = (pants: StyleRuleItem) => chatColorReason([top, pants, coat, sneakers])!
  assert.match(reason(denim), /블랙 코트.*화이트 스니커즈.*중간 톤의 블루 데님/)
  assert.doesNotMatch(reason({ ...denim, colorMode: 'patterned' }), /데님|중간 톤/)
  assert.doesNotMatch(reason({ ...denim, colorHex: '#111111' }), /중간 톤/)
})

test('색을 묻거나 일부 옷을 유지한 채 새 추천을 요청하면 배색 근거를 빠뜨리지 않는다', () => {
  const top = createItem('top', 'top', '니트', { colorHex: '#777872' })
  const bottom = createItem('bottom', 'bottom', '데님')
  const tip = '니트에 데님을 더해 가볍게 입는 출근룩으로 골랐어요.'
  for (const message of ['왜 이 색이 어울려?', '데님은 그대로 두고 출근룩 다시 추천', '이 배색은 어때?']) {
    const { summary } = chatExplanation([top, bottom], tip, undefined, message, [], new Set(), '')
    assert.match(summary, /그레이 니트/)
    assert.match(summary, /블랙 데님/)
  }
})

test('이너 위에 중간 옷을 입으면 겉옷과 이너가 바로 맞닿는다고 설명하지 않는다', () => {
  const top = createItem('top', 'top', '티셔츠', { colorHex: '#FFFFFF' })
  const bottom = createItem('bottom', 'bottom', '데님')
  const mid = createItem('mid', 'midlayer', '가디건', { colorHex: '#777872' })
  const coat = createItem('coat', 'outer', '코트')
  const text = chatColorReason([top, bottom, mid, coat])!
  assert.match(text, /그레이 가디건/)
  assert.doesNotMatch(text, /화이트|티셔츠|얼굴/)
})

test('조합 이유는 반복되는 소품 색과 한 가지 포인트를 구분하고 미확인 색은 건너뛴다', () => {
  const coat = createItem('coat', 'outer', '코트')
  const knit = createItem('knit', 'top', '니트', { colorHex: '#aaaaaa' })
  const bag = createItem('bag', 'accessory', '크로스백')
  const cap = createItem('cap', 'accessory', '비니', { colorHex: '#df2b34' })
  assert.match(chatColorReason([knit, coat, bag])!, /코트.*크로스백.*블랙/)
  assert.match(chatColorReason([knit, coat, cap])!, /레드 비니.*포인트/)
  for (const colorMode of ['patterned', 'multi', null]) {
    assert.doesNotMatch(chatColorReason([knit, coat, { ...cap, colorMode }])!, /비니/)
  }
  const hood = createItem('hood', 'top', '후드', { colorHex: '#df2b34' })
  assert.match(chatColorReason([hood, coat, bag])!, /크로스백.*레드 후드/)
  const colorful = { ...knit, colorHex: '#0055ff' }
  assert.doesNotMatch(chatColorReason([colorful, coat, cap])!, /비니.*포인트/)
})

test('스트릿 요청의 막연한 칭찬은 실제 옷의 특징으로 바꾸고 비슷한 칭찬은 포인트로 반복하지 않는다', () => {
  const items = [createItem('top', 'top', '후드'), createItem('pants', 'bottom', '카고 팬츠'), createItem('shoes', 'shoes', '스니커즈')]
  const { summary } = chatExplanation(items, '후드와 카고 팬츠가 잘 어울려요.',
    { mood: 'street', requiredItemIds: [], excludedItemIds: [], strictColorScheme: false }, '스트릿', [], new Set(), '')
  assert.match(summary, /후드.*카고 팬츠.*스트릿/)
  assert.doesNotMatch(summary, /잘 어울려요|한 벌처럼/)
  assert.equal(chatCombinationPoint(items, summary, '후드와 스니커즈가 잘 어울려요.', []), undefined)
})
