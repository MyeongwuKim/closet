import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { FashionItemAttributes } from '@closet/types'
import { ServiceError } from '../../graphql/errors.js'
import { imageRepository } from '../image/image.repository.js'
import {
  wardrobeRepository,
  type CreateWardrobeItemData,
  type UpdateWardrobeItemData,
} from './wardrobe.repository.js'
import { getWardrobeWearStats, wardrobeService } from './wardrobe.service.js'

test('과거에 배정만 한 일정과 취소한 착용은 옷별 착용 이력이 아니다', () => {
  const outfit = { items: [{ wardrobeItemId: 'planned' }] }
  const date = new Date('2026-08-20')
  const stats = getWardrobeWearStats([
    { date, outfit }, { date, wornAt: null, outfit },
    { date, wornAt: date, outfit: { items: [{ wardrobeItemId: 'confirmed' }] } },
  ])
  assert.equal(stats.has('planned'), false)
  assert.equal(stats.get('confirmed')?.wearCount, 1)
})

test('플래너 기록에서 아이템별 최근 착용일과 착용 횟수를 계산한다', () => {
  const stats = getWardrobeWearStats([
    {
      date: new Date('2026-08-23T00:00:00.000Z'),
      wornAt: new Date('2026-08-23T10:00:00Z'),
      outfit: {
        items: [
          { wardrobeItemId: 'top-1' },
          { wardrobeItemId: 'bottom-1' },
        ],
      },
    },
    {
      date: new Date('2026-08-25T00:00:00.000Z'),
      wornAt: new Date('2026-08-25T10:00:00Z'),
      outfit: { items: [{ wardrobeItemId: 'top-1' }] },
    },
  ])

  assert.equal(stats.get('top-1')?.wearCount, 2)
  assert.equal(
    stats.get('top-1')?.lastWornAt?.toISOString(),
    '2026-08-25T00:00:00.000Z',
  )
  assert.equal(stats.get('bottom-1')?.wearCount, 1)
})

test('같은 아이템의 같은 날짜 기록은 한 번만 센다', () => {
  const date = new Date('2026-08-25T00:00:00.000Z')
  const stats = getWardrobeWearStats([
    {
      date,
      wornAt: date,
      outfit: { items: [{ wardrobeItemId: 'top-1' }] },
    },
    {
      date,
      wornAt: date,
      outfit: { items: [{ wardrobeItemId: 'top-1' }] },
    },
  ])

  assert.equal(stats.get('top-1')?.wearCount, 1)
})

const legacyFashionAttributes: FashionItemAttributes = {
  layerRole: 'base',
  silhouette: 'relaxed',
  pattern: 'solid',
  material: 'knit',
  texture: 'ribbed',
  warmth: 'medium',
  formality: 0.4,
  confidence: 0.9,
}

const unknownShapeAttributes = {
  necklineStyle: 'unknown',
  frontOpeningStyle: 'unknown',
  pocketStyle: 'unknown',
} as const

function mockWardrobeCreate(t: TestContext) {
  t.mock.method(imageRepository, 'findOwnedByIds', async () => [
    { id: 'display-image', uploadStatus: 'ready', kind: 'wardrobeCutout', mimeType: 'image/png' },
  ])
  return t.mock.method(wardrobeRepository, 'create', async (data: CreateWardrobeItemData) => ({
    id: 'saved-item',
    ...data,
  }))
}

const createInput = {
  name: '그레이 골지 니트',
  displayImageAssetId: 'display-image',
  category: 'top' as const,
  seasons: ['autumn' as const],
}

test('보관 위치를 정규화해 등록하고 생략 유지·null 삭제로 수정한다', async (t) => {
  mockWardrobeCreate(t)
  const created = await wardrobeService.create('viewer', { ...createInput, storageLocation: '  본가　 겨울옷   박스  ' })
  assert.equal(created.storageLocation, '본가 겨울옷 박스')
  t.mock.method(wardrobeRepository, 'findById', async () => ({ ...created, storageLocation: '본가 겨울옷 박스' }) as never)
  t.mock.method(wardrobeRepository, 'update', async (_id: string, data: UpdateWardrobeItemData) => ({
    ...created, ...Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)),
  }) as never)
  assert.equal((await wardrobeService.update('viewer', 'saved-item', { name: '새 이름' })).storageLocation, '본가 겨울옷 박스')
  assert.equal((await wardrobeService.update('viewer', 'saved-item', { storageLocation: null })).storageLocation, null)
  await assert.rejects(wardrobeService.update('viewer', 'saved-item', { storageLocation: '가'.repeat(41) }), { code: 'INVALID_STORAGE_LOCATION' })
})

test('일시 보류는 유효한 미래 재개일을 저장하고 사유 해제 시 날짜도 비운다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-14T03:00:00Z') })
  const current = { category: 'top', additionalCategories: [], wearAvoidanceReason: null, recommendationResumeOn: null }
  t.mock.method(wardrobeRepository, 'findById', async () => current as never)
  t.mock.method(wardrobeRepository, 'update', async (_id: string, data: UpdateWardrobeItemData) => ({ ...current, ...data }) as never)
  const saved = await wardrobeService.update('viewer', 'item', { wearAvoidanceReason: 'temporarily_unused', recommendationResumeOn: '2026-11-15' })
  assert.equal(saved.recommendationResumeOn, '2026-11-15')
  const cleared = await wardrobeService.update('viewer', 'item', { wearAvoidanceReason: null })
  assert.equal(cleared.recommendationResumeOn, null)
  for (const recommendationResumeOn of [undefined, '2026-11-14', '2026-02-30']) {
    await assert.rejects(wardrobeService.update('viewer', 'item', { wearAvoidanceReason: 'temporarily_unused', recommendationResumeOn }), { code: 'INVALID_WEAR_PREFERENCE' })
  }
})

test('원본 하나로 새 옷을 저장하면 표시 사진과 원본이 같은 자산을 가리킨다', async (t) => {
  t.mock.method(imageRepository, 'findOwnedByIds', async () => [
    { id: 'display-image', uploadStatus: 'ready', kind: 'wardrobeOriginal', mimeType: 'image/jpeg' },
  ])
  const create = t.mock.method(wardrobeRepository, 'create', async (data: CreateWardrobeItemData) => ({ id: 'saved-item', ...data }))
  await wardrobeService.create('viewer', createInput)
  assert.equal(create.mock.calls[0]?.arguments[0].displayImageAssetId, 'display-image')
  assert.equal(create.mock.calls[0]?.arguments[0].originalImageAssetId, 'display-image')
})

test('잘라낸 사진을 표시하면서 별도의 편집 전 원본을 보관한다', async (t) => {
  t.mock.method(imageRepository, 'findOwnedByIds', async () => [
    { id: 'display-image', uploadStatus: 'ready', kind: 'wardrobeOriginal', mimeType: 'image/png' },
    { id: 'original-image', uploadStatus: 'ready', kind: 'wardrobeOriginal', mimeType: 'image/webp' },
  ])
  const create = t.mock.method(wardrobeRepository, 'create', async (data: CreateWardrobeItemData) => ({ id: 'saved-item', ...data }))
  await wardrobeService.create('viewer', { ...createInput, originalImageAssetId: 'original-image' })
  assert.equal(create.mock.calls[0]?.arguments[0].displayImageAssetId, 'display-image')
  assert.equal(create.mock.calls[0]?.arguments[0].originalImageAssetId, 'original-image')
})

test('생성 룩북 이미지를 옷 원본 사진으로 붙이지 못하게 해 고아 정리와의 새 참조 경합을 막는다', async (t) => {
  t.mock.method(imageRepository, 'findOwnedByIds', async () => [
    { id: 'display-image', uploadStatus: 'ready', kind: 'wardrobeCutout', mimeType: 'image/png' },
    { id: 'generated-image', uploadStatus: 'ready', kind: 'outfitGenerated', mimeType: 'image/png' },
  ])
  const create = t.mock.method(wardrobeRepository, 'create', async () => ({ id: 'saved-item' }) as never)
  await assert.rejects(wardrobeService.create('viewer', { ...createInput, originalImageAssetId: 'generated-image' }), { code: 'INVALID_IMAGE_KIND' })
  assert.equal(create.mock.callCount(), 0)
})

test('옷 원본으로 업로드한 본인 자산은 기존 저장 경로를 유지한다', async (t) => {
  t.mock.method(imageRepository, 'findOwnedByIds', async () => [
    { id: 'display-image', uploadStatus: 'ready', kind: 'wardrobeCutout', mimeType: 'image/png' },
    { id: 'original-image', uploadStatus: 'ready', kind: 'wardrobeOriginal', mimeType: 'image/jpeg' },
  ])
  const create = t.mock.method(wardrobeRepository, 'create', async (data: CreateWardrobeItemData) => ({ id: 'saved-item', ...data }))
  await wardrobeService.create('viewer', { ...createInput, originalImageAssetId: 'original-image' })
  assert.equal(create.mock.calls[0]?.arguments[0].originalImageAssetId, 'original-image')
})

test('전체 골지와 독립적으로 세 부위의 시보리 판정을 저장한다', async (t) => {
  const create = mockWardrobeCreate(t)
  const fashionAttributes: FashionItemAttributes = {
    ...legacyFashionAttributes,
    ...unknownShapeAttributes,
    ribbedCuffs: 'present',
    ribbedHem: 'absent',
    ribbedNeckline: 'unknown',
  }

  await wardrobeService.create('viewer', { ...createInput, fashionAttributes })

  assert.deepEqual(create.mock.calls[0]?.arguments[0].fashionAttributes, fashionAttributes)
})

test('구버전 입력의 시보리 누락과 null은 unknown으로 저장한다', async (t) => {
  const cases = [
    { name: '필드 누락', attributes: legacyFashionAttributes },
    {
      name: 'nullable 필드',
      attributes: {
        ...legacyFashionAttributes,
        ribbedCuffs: null,
        ribbedHem: null,
        ribbedNeckline: null,
      },
    },
  ]

  for (const example of cases) {
    await t.test(example.name, async (t) => {
      const create = mockWardrobeCreate(t)
      await wardrobeService.create('viewer', {
        ...createInput,
        fashionAttributes: example.attributes,
      })

      assert.deepEqual(create.mock.calls[0]?.arguments[0].fashionAttributes, {
        ...legacyFashionAttributes,
        ...unknownShapeAttributes,
        ribbedCuffs: 'unknown',
        ribbedHem: 'unknown',
        ribbedNeckline: 'unknown',
      })
    })
  }
})

test('패션 분석 자체가 없는 기존 입력에는 속성을 임의 생성하지 않는다', async (t) => {
  const create = mockWardrobeCreate(t)
  await wardrobeService.create('viewer', { ...createInput, fashionAttributes: null })
  assert.equal(create.mock.calls[0]?.arguments[0].fashionAttributes, undefined)
})

test('브랜드명의 앞뒤 공백과 연속 공백을 정리해 저장한다', async (t) => {
  const create = mockWardrobeCreate(t)
  await wardrobeService.create('viewer', {
    ...createInput,
    brandName: '  무신사   스탠다드  ',
  })

  assert.equal(
    create.mock.calls[0]?.arguments[0].brandName,
    '무신사 스탠다드',
  )
})

test('저장된 브랜드명을 중복 없이 정리해 선택 목록으로 반환한다', async (t) => {
  t.mock.method(wardrobeRepository, 'findBrandNames', async () => [
    { brandName: 'COS' },
    { brandName: 'cos' },
    { brandName: '  무신사   스탠다드 ' },
    { brandName: null },
  ])

  assert.deepEqual(await wardrobeService.listBrands('viewer'), [
    '무신사 스탠다드',
    'COS',
  ])
})

test('브랜드 삭제는 사용자 범위에서 같은 브랜드의 표기를 찾아 보관한 옷까지 브랜드만 해제한다', async (t) => {
  const read = t.mock.method(wardrobeRepository, 'findBrandNames', async (_userId: string, _includeArchived?: boolean) => [
    { brandName: 'COS' }, { brandName: 'cos' }, { brandName: '  ＣＯＳ  ' },
    { brandName: 'COS' }, { brandName: 'COS STUDIO' }, { brandName: null },
  ])
  const clear = t.mock.method(wardrobeRepository, 'clearBrandName', async (_userId: string, _brandNames: string[]) => ({ count: 4 }))

  assert.equal(await wardrobeService.deleteBrand('viewer', '  cos '), 4)
  assert.deepEqual(read.mock.calls[0]?.arguments, ['viewer', true])
  assert.deepEqual(clear.mock.calls[0]?.arguments, ['viewer', ['COS', 'cos', '  ＣＯＳ  ']])
})

test('등록되지 않은 브랜드를 삭제하면 옷을 갱신하지 않고 0을 반환한다', async (t) => {
  t.mock.method(wardrobeRepository, 'findBrandNames', async () => [{ brandName: '러프사이드' }])
  const clear = t.mock.method(wardrobeRepository, 'clearBrandName', async () => ({ count: 0 }))
  assert.equal(await wardrobeService.deleteBrand('viewer', '스테디 에브리웨어'), 0)
  assert.equal(clear.mock.callCount(), 0)
})

test('비어 있거나 너무 긴 브랜드 삭제 요청은 조회 전에 거절한다', async (t) => {
  const read = t.mock.method(wardrobeRepository, 'findBrandNames', async () => [])
  for (const brand of [' \t ', 'A'.repeat(51)]) {
    await assert.rejects(wardrobeService.deleteBrand('viewer', brand), (error: unknown) =>
      error instanceof ServiceError && error.code === 'INVALID_WARDROBE_BRAND',
    )
  }
  assert.equal(read.mock.callCount(), 0)
})

test('옷 정보 수정 시 선택한 브랜드명을 정리해 DB 업데이트 값으로 전달한다', async (t) => {
  t.mock.method(wardrobeRepository, 'findById', async () => ({
    category: 'bottom',
    additionalCategories: [],
  }) as never)
  const update = t.mock.method(
    wardrobeRepository,
    'update',
    async (_itemId: string, data: UpdateWardrobeItemData) => data as never,
  )

  await wardrobeService.update('viewer', 'item-1', {
    brandName: '  리파사이드  ',
  })

  assert.equal(
    update.mock.calls[0]?.arguments[1].brandName,
    '리파사이드',
  )
})

test('잘못된 시보리 값은 unknown으로 덮어 저장하지 않고 거절한다', async (t) => {
  for (const field of ['ribbedCuffs', 'ribbedHem', 'ribbedNeckline'] as const) {
    await t.test(field, async (t) => {
      const create = mockWardrobeCreate(t)
      await assert.rejects(
        wardrobeService.create('viewer', {
          ...createInput,
          fashionAttributes: {
            ...legacyFashionAttributes,
            [field]: 'ribbed',
          } as FashionItemAttributes,
        }),
        (error: unknown) => error instanceof ServiceError && error.code === 'INVALID_FASHION_ATTRIBUTES',
      )
      assert.equal(create.mock.callCount(), 0)
    })
  }
})

test('스탠드칼라를 일반 칼라로 바꾸지 않고 옷장에 저장한다', async (t) => {
  const create = mockWardrobeCreate(t)
  await wardrobeService.create('viewer', {
    ...createInput,
    category: 'outer',
    fashionAttributes: { ...legacyFashionAttributes, layerRole: 'outer', necklineStyle: 'standCollar' },
  })

  const attributes = create.mock.calls[0]?.arguments[0].fashionAttributes
  assert.ok(attributes && typeof attributes === 'object' && 'necklineStyle' in attributes)
  assert.equal(attributes.necklineStyle, 'standCollar')
})

test('하의의 형태 정보가 없으면 임의 추측 대신 unknown으로 저장한다', async (t) => {
  const create = mockWardrobeCreate(t)
  await wardrobeService.create('viewer', {
    ...createInput,
    category: 'bottom',
    fashionAttributes: {
      ...legacyFashionAttributes,
      layerRole: 'single',
    },
  })

  assert.deepEqual(create.mock.calls[0]?.arguments[0].fashionAttributes, {
    ...legacyFashionAttributes,
    ...unknownShapeAttributes,
    layerRole: 'single',
    ribbedCuffs: 'unknown',
    ribbedHem: 'unknown',
    ribbedNeckline: 'unknown',
    bottomLegShape: 'unknown',
    bottomWaistStyle: 'unknown',
    bottomFrontPleats: 'unknown',
  })
})

test('수정한 소재와 보온감을 패션 속성에 저장한다', async (t) => {
  t.mock.method(wardrobeRepository, 'findById', async () => ({
    category: 'top',
    additionalCategories: [],
  }) as never)
  const update = t.mock.method(
    wardrobeRepository,
    'update',
    async (_itemId: string, data: UpdateWardrobeItemData) => data as never,
  )

  await wardrobeService.update('viewer', 'item-1', {
    fashionAttributes: {
      ...legacyFashionAttributes,
      material: 'wool',
      warmth: 'heavy',
    },
  })

  assert.deepEqual(update.mock.calls[0]?.arguments[1].fashionAttributes, {
    ...legacyFashionAttributes,
    ...unknownShapeAttributes,
    material: 'wool',
    warmth: 'heavy',
    ribbedCuffs: 'unknown',
    ribbedHem: 'unknown',
    ribbedNeckline: 'unknown',
  })
})

test('옷 등록·수정은 한글과 특수문자를 유지하고 너무 긴 이름과 제어문자를 거절한다', async (t) => {
  const create = mockWardrobeCreate(t)
  const name = '봄 <셔츠> & "바지" 👖'.padEnd(40, '옷')
  const created = await wardrobeService.create('viewer', { ...createInput, name })
  assert.equal(created.name, name)
  t.mock.method(wardrobeRepository, 'findById', async () => created)
  const update = t.mock.method(wardrobeRepository, 'update', async () => created)
  for (const [field, code] of [
    [{ name: name + '옷' }, 'INVALID_WARDROBE_ITEM'],
    [{ name: '옷\u0000' }, 'INVALID_WARDROBE_ITEM'],
    [{ brandName: '브랜드\u007f' }, 'INVALID_WARDROBE_BRAND'],
    [{ tags: ['색\u0007상'] }, 'INVALID_WARDROBE_TAGS'],
    [{ storageLocation: '위치\u0080' }, 'INVALID_STORAGE_LOCATION'],
    [{ colorName: '색'.repeat(31) }, 'INVALID_WARDROBE_COLOR'],
    [{ subcategory: '옷'.repeat(41) }, 'INVALID_WARDROBE_ITEM'],
  ] as const) {
    const input = 'tags' in field ? { tags: [...field.tags] } : field
    await assert.rejects(wardrobeService.create('viewer', { ...createInput, ...input }), { code })
    await assert.rejects(wardrobeService.update('viewer', created.id, input), { code })
  }
  assert.equal(create.mock.callCount(), 1)
  assert.equal(update.mock.callCount(), 0)
})

test('표준 유형 밖의 디자인 설명과 추천용 스타일은 옷 속성 JSON에 저장한다', async (t) => {
  const create = mockWardrobeCreate(t)
  const added = {
    primaryStyle: 'minimal', secondaryStyles: ['casual', 'classic'],
    designType: 'other', designDescription: '옆선 배색이 있는 니트', length: 'regular',
    shoulderType: 'raglan', designDetails: ['piping'], designComplexity: 'simple',
    visualWeight: 'light', logoVisibility: null, colorComposition: 'two_tone',
  } satisfies Partial<FashionItemAttributes>
  await wardrobeService.create('viewer', { ...createInput, fashionAttributes: { ...legacyFashionAttributes, ...added } })
  const stored = create.mock.calls[0]?.arguments[0].fashionAttributes as unknown as FashionItemAttributes
  for (const [key, value] of Object.entries(added)) {
    assert.deepEqual(stored[key as keyof FashionItemAttributes], value)
  }
})

test('추천용 속성은 미분류를 허용하되 유효하지 않은 조합은 저장하지 않는다', async (t) => {
  const create = mockWardrobeCreate(t)
  for (const invalid of [
    { primaryStyle: null, secondaryStyles: ['classic'] },
    { primaryStyle: 'casual', secondaryStyles: ['classic', 'minimal', 'formal'] },
    { primaryStyle: 'casual', secondaryStyles: ['minimal', 'minimal'] },
    { designType: 'other', designDescription: '숨은\n명령' },
    { designType: 'duffle_coat', designDescription: '불필요한 설명' },
    { designDetails: ['toggle_button', 'toggle_button'] },
    { colorComposition: 'maybe' },
  ]) {
    await assert.rejects(wardrobeService.create('viewer', {
      ...createInput, fashionAttributes: { ...legacyFashionAttributes, ...invalid } as FashionItemAttributes,
    }), { code: 'INVALID_FASHION_ATTRIBUTES' })
  }
  assert.equal(create.mock.callCount(), 0)
  await wardrobeService.create('viewer', {
    ...createInput, fashionAttributes: { ...legacyFashionAttributes, primaryStyle: null, secondaryStyles: [] },
  })
  assert.equal(create.mock.callCount(), 1)
})

test('구버전의 동일 카테고리 수정만 기존 스타일 분석을 이어받고 명시적 초기화는 보존한다', async (t) => {
  const saved = {
    primaryStyle: 'minimal', secondaryStyles: ['casual'],
    designType: 'other', designDescription: '어깨를 따라 이어지는 선',
  }
  t.mock.method(wardrobeRepository, 'findById', async () => ({
    category: 'top', additionalCategories: [],
    fashionAttributes: { ...legacyFashionAttributes, ...saved },
  }) as never)
  const update = t.mock.method(wardrobeRepository, 'update',
    async (_itemId: string, data: UpdateWardrobeItemData) => data as never)
  const edits = { ...legacyFashionAttributes, warmth: 'heavy' } as const
  await wardrobeService.update('viewer', 'item-1', { fashionAttributes: edits })
  await wardrobeService.update('viewer', 'item-1', { fashionAttributes: { ...edits, primaryStyle: null } })
  await wardrobeService.update('viewer', 'item-1', { fashionAttributes: edits, category: 'outer' })
  const [legacy, cleared, changed] = update.mock.calls.map(({ arguments: args }) =>
    args[1].fashionAttributes as unknown as FashionItemAttributes)
  assert.equal(legacy.warmth, 'heavy')
  assert.equal(legacy.primaryStyle, saved.primaryStyle)
  assert.deepEqual(legacy.secondaryStyles, saved.secondaryStyles)
  assert.equal(legacy.designDescription, saved.designDescription)
  assert.equal(cleared.primaryStyle, null)
  assert.equal(cleared.secondaryStyles, undefined)
  assert.equal(changed.primaryStyle, undefined)
})
