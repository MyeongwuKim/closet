import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { ClothingCategory } from '@closet/types'
import { getAccessoryRole, isLookbookPhotoAccessory } from '@closet/types/outfit-items'
import { imageRepository } from '../image/image.repository.js'
import { userRepository } from '../user/user.repository.js'
import { wardrobeRepository } from '../wardrobe/wardrobe.repository.js'
import {
  getLookbookBagGuide,
  getLookbookGenderConstraint,
  getLookbookHairGuide,
  getLookbookHemTarget,
  lookbookGarmentLengthGuide,
  outfitPreviewService,
} from './outfit-preview.service.js'
import {
  describeLookbookFabric,
  lookbookFabricPreservationGuide,
} from './lookbook-fabric-guide.js'

test('여성 근육형은 근육과 넓은 어깨를 남성 모델로 재해석하지 않는다', () => {
  const guide = getLookbookGenderConstraint('female')

  assert.match(guide, /adult woman only/)
  assert.match(guide, /adult female anatomy and an adult female skeletal frame/)
  assert.match(guide, /selected build is athletic/)
  assert.match(guide, /visible training and muscle definition on a woman/)
  assert.match(guide, /A broad build alone does not imply muscle definition/)
  assert.match(guide, /Explicit saved measurements take priority/)
  assert.match(guide, /Never reinterpret muscularity/)
  assert.match(guide, /missing body measurements/)
  assert.match(guide, /adult man or a male-presenting mannequin/)
})

test('여성 모델의 머리는 어깨를 지나 윗가슴까지 내려오는 긴 생머리로 유지한다', () => {
  const guide = getLookbookHairGuide('female')

  assert.match(guide, /straight dark long hair/)
  assert.match(guide, /extend clearly past the shoulders by about 15 to 25 cm/)
  assert.match(guide, /reach the upper chest and upper back/)
  assert.match(guide, /not a bob, lob, shoulder-length cut/)
  assert.match(guide, /ends must never stop at the shoulders/)
  assert.match(guide, /long ends visibly inside the crop/)
  assert.match(guide, /Most hair should fall behind the shoulders/)
})

test('저장된 총장을 키에 맞춰 유지하고 모든 상의를 자연스럽게 빼 입힌다', () => {
  assert.match(lookbookGarmentLengthGuide, /mandatory garment proportion/)
  assert.match(lookbookGarmentLengthGuide, /scale that length against the saved model heightCm/)
  assert.match(lookbookGarmentLengthGuide, /Keep every top fully untucked/)
  assert.match(lookbookGarmentLengthGuide, /measured shoulder-to-hem length as the garment’s unstretched proportion/)
  assert.match(lookbookGarmentLengthGuide, /A pullover or another layer that cannot open fully may naturally cover an inner hem/)
  assert.match(lookbookGarmentLengthGuide, /with an open front, show the natural inner hem/)
  assert.match(lookbookGarmentLengthGuide, /If a knit has a separate ribbed bottom band clearly visible/)
  assert.match(lookbookGarmentLengthGuide, /a small, soft fold of knit fabric just above the band/)
  assert.match(lookbookGarmentLengthGuide, /Never use a full tuck, half tuck, French tuck/)
  assert.match(lookbookGarmentLengthGuide, /Do not invent a belt/)
})

test('키 165cm에 총장 68cm인 니트는 실측 비율을 전달하며 특정 골반 위치로 단정하지 않는다', () => {
  const target = getLookbookHemTarget('top', 68, 165)

  assert.match(target!, /shoulderToHemCm=68/)
  assert.match(target!, /garmentLengthToModelHeight=41\.2%/)
  assert.match(target!, /without imposing a universal waist or hip cutoff/)
})

test('신발을 고르지 않은 룩북에는 임의의 운동화나 양말을 추가하지 않는다', async (t) => {
  const request = await requestMockPreview(t)
  assert.match(request.prompt, /No footwear was selected/)
  assert.match(request.prompt, /Show the model barefoot/)
  assert.match(request.prompt, /Do not invent shoes, sneakers, sandals or socks/)
  assert.doesNotMatch(request.prompt, /Critical garment-to-body fit|nominalWaistEaseCm=/)
})

test('룩북은 선택하지 않은 이너를 추가하지 않고 원본 브이넥 깊이와 밑단을 유지하도록 요청한다', async (t) => {
  const request = await requestMockPreview(t)
  const prompt = request.prompt
  assert.match(prompt, /do not add a T-shirt, collar, insert, or fabric edge at the neckline or below the hem/)
  assert.match(prompt, /A shallow V-neck must stay shallow/)
  assert.match(prompt, /If an inner top was selected, preserve that specific layer/)
  assert.doesNotMatch(prompt, /Add one plain lightweight white crew-neck T-shirt/)
})

test('룩북 이미지 요청은 코트별 스탠드칼라 구조를 구분하고 기존 코트는 원본을 따른다', async (t) => {
  const inputCoats = [
    { ...createPreviewItem('stand', 'outer', { necklineStyle: 'standCollar' }), name: '듀크 코트' },
    { ...createPreviewItem('legacy', 'outer', { necklineStyle: 'collar' }), name: '스탠드카라 코트' },
    { ...createPreviewItem('folded', 'outer', { necklineStyle: 'collar' }), name: '싱글 코트' },
  ]
  for (const coat of inputCoats) {
    await t.test(coat.name, async (t) => {
      const request = await requestMockPreview(t, { necklineStyle: 'collar' }, [coat])
      const prompt = request.prompt
      const knitLine = prompt.split('\n').find((line) => line.startsWith('참조 이미지 1 /'))
      const coatLine = prompt.split('\n').find((line) => line.startsWith('참조 이미지 3 /'))

      assert.match(prompt, /keep that stand collar upright even with the front open/)
      assert.match(prompt, /Preserve real folded collars and lapels where they are visible/)
      assert.match(prompt, /transfer an inner polo or shirt collar onto the outerwear/)
      assert.doesNotMatch(knitLine!, /Stand collar:/)
      if (coat.id === 'folded') assert.doesNotMatch(coatLine!, /Stand collar:/)
      else assert.match(coatLine!, /Stand collar:.*Keep this band upright even when the garment is worn open.*or lapels/)
    })
  }
})

test('코듀로이는 세로 골과 입체 음영을 생성 지침으로 전달한다', () => {
  const description = describeLookbookFabric({
    name: '브라운 코듀로이 팬츠',
    subcategory: '일반 긴바지',
    fashionAttributes: {
      material: 'cotton',
      texture: 'corduroy',
      pattern: 'solid',
    },
  })

  assert.match(description, /material=cotton/)
  assert.match(description, /texture=corduroy/)
  assert.match(description, /continuous raised vertical corduroy wales/)
  assert.match(description, /never turn it into plain cotton, denim, or a flat matte surface/)
  assert.match(lookbookFabricPreservationGuide, /hard garment-identity constraints/)
  assert.match(lookbookFabricPreservationGuide, /clearly visible at normal lookbook viewing size/)
})

test('구버전 아이템은 이름에서 코듀로이 질감을 보완한다', () => {
  const description = describeLookbookFabric({
    name: '올리브 골덴 팬츠',
    subcategory: '팬츠',
    fashionAttributes: {
      material: 'unknown',
      texture: 'unknown',
      pattern: 'solid',
    },
  })

  assert.match(description, /texture=corduroy/)
})

function createPreviewItem(id: string, category: ClothingCategory, fashionAttributes?: unknown) {
  return {
    id,
    name: category === 'top' ? '그레이 니트' : '차콜 팬츠',
    category,
    subcategory: category === 'top' ? '니트' : '팬츠',
    colorName: '그레이',
    fashionAttributes,
    displayImageAsset: { deliveryUrl: `https://wardrobe.example.test/${id}.png` },
  }
}

type CapturedImageRequest = { size: string; prompt: string; quality: string; output_format: string; output_compression?: number; images: { image_url: string }[] }

function readImageRequest(options: RequestInit | undefined): CapturedImageRequest {
  assert.equal(options?.method, 'POST')
  assert.equal(new Headers(options?.headers).get('content-type'), 'application/json')
  assert.ok(typeof options?.body === 'string')
  return JSON.parse(options.body) as CapturedImageRequest
}

async function requestMockPreview(
  t: TestContext,
  attributes?: unknown,
  extraItems: ReturnType<typeof createPreviewItem>[] = [],
  profile: Awaited<ReturnType<typeof userRepository.findViewerById>> = null,
  measurements: Record<string, { totalLengthCm?: number; chestWidthCm?: number; shoulderWidthCm?: number; sleeveLengthCm?: number; waistWidthCm?: number; hipWidthCm?: number; thighWidthCm?: number }> = {},
) {
  const items = [createPreviewItem('top', 'top', attributes), createPreviewItem('bottom', 'bottom'), ...extraItems]
    .map((item) => ({ ...item, ...measurements[item.id] }))
  t.mock.method(userRepository, 'findViewerById', async () => profile)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => [...items].reverse())
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })

  const requests: CapturedImageRequest[] = []
  t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    requests.push(readImageRequest(options))
    return Response.json({ data: [{ b64_json: Buffer.from('mock-preview').toString('base64') }] })
  })

  await outfitPreviewService.generate('viewer', items.map(item => item.id))
  assert.equal(requests.length, 1)
  return requests[0]!
}

test('앱은 gpt-image-2에만 작은 JPEG를 요청하고 평가와 기존 모델은 세로 PNG를 유지한다', async (t) => {
  const items = [createPreviewItem('top', 'top'), createPreviewItem('bottom', 'bottom')]
  t.mock.method(userRepository, 'findViewerById', async () => null)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => items)
  const requests: CapturedImageRequest[] = []
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options?: RequestInit) => {
    requests.push(readImageRequest(options))
    return Response.json({ data: [{ b64_json: 'fixture' }] })
  })
  const env = process.env
  process.env = { ...env, OPENAI_API_KEY: 'test-key', OPENAI_IMAGE_MODEL: 'gpt-image-2' }
  t.after(() => { process.env = env })
  const generate = (mobileOutput: boolean) => outfitPreviewService.generate('viewer', ['top', 'bottom'], null, { mobileOutput })
  assert.equal((await generate(true)).mimeType, 'image/jpeg')
  assert.equal((await generate(false)).mimeType, 'image/png')
  process.env.OPENAI_IMAGE_MODEL = 'gpt-image-1'
  assert.equal((await generate(true)).mimeType, 'image/png')
  assert.deepEqual(requests.map((r) => [r.size, r.quality, r.output_format, r.output_compression]), [
    ['768x1152', 'medium', 'jpeg', 92],
    ['1024x1536', 'medium', 'png', undefined],
    ['1024x1536', 'medium', 'png', undefined],
  ])
})

test('룩북은 선택 순서대로 원본 URL을 우선 전달하고 없으면 표시 사진을 사용한다', async (t) => {
  const original = 'https://wardrobe.example.test/original-top.jpg'
  const items = [{ ...createPreviewItem('top', 'top'), originalImageAsset: { deliveryUrl: original } }, createPreviewItem('bottom', 'bottom')]
  t.mock.method(userRepository, 'findViewerById', async () => null)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => items)
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })

  const fetch = t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    assert.deepEqual(readImageRequest(options).images, [{ image_url: original }, { image_url: items[1].displayImageAsset.deliveryUrl }])
    return Response.json({ data: [{ b64_json: Buffer.from('mock-preview').toString('base64') }] })
  })
  const onBeforeRequest = t.mock.fn(async () => {})

  await outfitPreviewService.generate('viewer', ['top', 'bottom'], undefined, { onBeforeRequest })
  assert.equal(onBeforeRequest.mock.callCount(), 1)
  assert.equal(fetch.mock.callCount(), 1)
})

test('이미지 API가 2분을 넘겨 응답해도 기존 룩북 요청으로 결과를 받는다', async (t) => {
  const items = [createPreviewItem('top', 'top'), createPreviewItem('bottom', 'bottom')]
  t.mock.method(userRepository, 'findViewerById', async () => null)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => items)
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })

  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    const controller = new AbortController()
    setTimeout(() => controller.abort(new DOMException('Image request timed out', 'TimeoutError')), ms)
    return controller.signal
  })

  let providerCalls = 0
  t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    providerCalls += 1
    assert.ok(options?.signal)
    t.mock.timers.tick(150_000)
    options.signal.throwIfAborted()
    return Response.json({ data: [{ b64_json: 'bW9jay1wcmV2aWV3' }] })
  })

  const preview = await outfitPreviewService.generate('viewer', ['top', 'bottom'])
  assert.equal(preview.imageBase64, 'bW9jay1wcmV2aWV3')
  assert.equal(providerCalls, 1)
})

test('실제 생성 요청에 최신 신체 수치·옷 여유·재킷과 이너의 상대 기장을 함께 전달한다', async (t) => {
  const profile = {
    styleProfile: {
      gender: 'male', bodyBuild: 'athletic', heightCm: 180, weightKg: 85,
      shoulderWidthCm: 48, chestCircumferenceCm: 104, waistCircumferenceCm: 82,
      hipCircumferenceCm: 100, thighCircumferenceCm: 70, inseamCm: 82, preferredFit: 'wide',
    },
  } as Awaited<ReturnType<typeof userRepository.findViewerById>>
  const jacket = { ...createPreviewItem('jacket', 'outer'), name: '짧은 재킷', subcategory: '재킷' }
  const request = await requestMockPreview(t, undefined, [jacket], profile, {
    top: { totalLengthCm: 74, chestWidthCm: 55, shoulderWidthCm: 50, sleeveLengthCm: 56 },
    bottom: { totalLengthCm: 103, waistWidthCm: 50, hipWidthCm: 60, thighWidthCm: 35 },
    jacket: { totalLengthCm: 58, chestWidthCm: 60 },
  })
  const prompt = request.prompt
  assert.match(prompt, /키 180cm, 몸무게 85kg, 어깨너비 48cm, 가슴둘레 104cm/)
  assert.match(prompt, /허리둘레 82cm, 엉덩이둘레 100cm, 허벅지둘레 70cm, 인심 82cm/)
  assert.match(prompt, /naturally trained muscular build/)
  assert.match(prompt, /참조 이미지 1.*총장 74cm/)
  assert.match(prompt, /참조 이미지 1.*nominalChestEaseCm=6/)
  assert.match(prompt, /참조 이미지 2.*nominalWaistEaseCm=18/)
  assert.match(prompt, /참조 이미지 2.*nominalHipEaseCm=20/)
  assert.match(prompt, /참조 이미지 2.*nominalThighEaseCm=0/)
  assert.match(prompt, /참조 이미지 2.*thighVisualCue=close:/)
  assert.match(prompt, /ZERO nominal spare circumference/)
  assert.match(prompt, /Saved body thigh circumference=70cm around ONE upper thigh/)
  assert.match(prompt, /허벅지 단면 35cm/)
  assert.match(prompt, /참조 이미지 2.*허리 단면 50cm, 엉덩이 단면 60cm/)
  assert.ok(prompt.indexOf('Critical garment-to-body fit') < prompt.indexOf('Reference garment order'))
  assert.match(prompt, /fit cues take priority over the preferred styling fit/)
  assert.match(prompt, /참조 이미지 1.*bodyLengthCm=74; sleeveLengthCm=56; nominalBodyMinusSleeveLengthCm=18/)
  assert.match(prompt, /Inner reference image 1 totalLengthCm=74; outer reference image 3 totalLengthCm=58/)
  assert.match(prompt, /inner garment is nominally 16 cm longer/)
  assert.match(prompt, /The body profile, garment measurements and visible garment proportions always take priority/)
})

test('같은 옷을 다시 생성하면 변경된 체형·키·둘레·선호 핏을 새 요청에 반영한다', async (t) => {
  let profile = {
    styleProfile: {
      gender: 'male', bodyBuild: 'slim', heightCm: 160, weightKg: 50,
      shoulderWidthCm: 40, chestCircumferenceCm: 80, waistCircumferenceCm: 65,
      hipCircumferenceCm: 85, thighCircumferenceCm: 50, inseamCm: 70, preferredFit: 'skinny',
    },
  } as Awaited<ReturnType<typeof userRepository.findViewerById>>
  const items = [
    { ...createPreviewItem('top', 'top'), totalLengthCm: 72, chestWidthCm: 55 },
    { ...createPreviewItem('bottom', 'bottom'), waistWidthCm: 50, hipWidthCm: 60, thighWidthCm: 35 },
  ]
  const viewer = t.mock.method(userRepository, 'findViewerById', async () => profile)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => items)
  const prompts: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    prompts.push(readImageRequest(options).prompt)
    return Response.json({ data: [{ b64_json: Buffer.from('mock-preview').toString('base64') }] })
  })
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })

  await outfitPreviewService.generate('viewer', ['top', 'bottom'])
  profile = {
    styleProfile: {
      gender: 'male', bodyBuild: 'broad', heightCm: 185, weightKg: 95,
      shoulderWidthCm: 50, chestCircumferenceCm: 110, waistCircumferenceCm: 92,
      hipCircumferenceCm: 108, thighCircumferenceCm: 70, inseamCm: 85, preferredFit: 'wide',
    },
  } as typeof profile
  await outfitPreviewService.generate('viewer', ['top', 'bottom'])

  assert.equal(viewer.mock.callCount(), 2)
  assert.equal(prompts.length, 2)
  assert.match(prompts[0]!, /마른 체형, 키 160cm, 몸무게 50kg/)
  assert.match(prompts[0]!, /nominalChestEaseCm=30/)
  assert.match(prompts[0]!, /nominalWaistEaseCm=35/)
  assert.match(prompts[0]!, /nominalHipEaseCm=35/)
  assert.match(prompts[0]!, /nominalThighEaseCm=20/)
  assert.match(prompts[0]!, /garmentLengthToModelHeight=45\.0%/)
  assert.match(prompts[1]!, /골격과 체격이 큰 체형, 키 185cm, 몸무게 95kg/)
  assert.match(prompts[1]!, /어깨너비 50cm, 가슴둘레 110cm, 허리둘레 92cm, 엉덩이둘레 108cm, 허벅지둘레 70cm, 인심 85cm/)
  assert.match(prompts[1]!, /Preferred styling fit: 여유로운 착용감/)
  assert.match(prompts[1]!, /nominalChestEaseCm=0/)
  assert.match(prompts[1]!, /nominalWaistEaseCm=8/)
  assert.match(prompts[1]!, /nominalHipEaseCm=12/)
  assert.match(prompts[1]!, /nominalThighEaseCm=0/)
  assert.match(prompts[1]!, /garmentLengthToModelHeight=38\.9%/)
  assert.doesNotMatch(prompts[1]!, /키 160cm|몸무게 50kg|가슴둘레 80cm/)
})

test('176cm·100kg의 보통 체형은 상세 둘레 없이도 옷 도안보다 체격 지침을 우선한다', async (t) => {
  const profile = { styleProfile: {
    gender: 'male', bodyBuild: 'average', heightCm: 176, weightKg: 100,
    shoulderWidthCm: null, chestCircumferenceCm: null, waistCircumferenceCm: null,
    hipCircumferenceCm: null, inseamCm: null, preferredFit: 'regular',
  } } as Awaited<ReturnType<typeof userRepository.findViewerById>>
  const request = await requestMockPreview(t, undefined, [], profile)
  const prompt = request.prompt
  assert.match(prompt, /키 176cm, 몸무게 100kg/)
  assert.match(prompt, /heightCm=176; weightKg=100/)
  assert.match(prompt, /not a medium-weight or slim-waist preset/)
  assert.match(prompt, /describe the garments, not the wearer's body or body width/)
  assert.match(prompt, /preserve a broad waist and a rounded abdomen/)
  assert.ok(prompt.indexOf('Critical model body size') < prompt.indexOf('Reference garment order'))
  assert.doesNotMatch(prompt, /가슴둘레 \d+cm|허리둘레 \d+cm|엉덩이둘레 \d+cm/)
})

test('같은 여성 160cm·80kg 프로필에 상세 치수를 추가하면 요청에 부위별 윤곽과 실측 핏을 전달한다', async (t) => {
  const styleProfile = { gender: 'female', bodyBuild: 'average', heightCm: 160, weightKg: 80 }
  const measurements = { bottom: { waistWidthCm: 45, hipWidthCm: 56, thighWidthCm: 34.5 } }
  const asViewer = (body: object) => ({ styleProfile: { ...styleProfile, ...body } }) as Awaited<ReturnType<typeof userRepository.findViewerById>>

  await t.test('기본 프로필은 체격을 표현하고 실측 핏을 추정하지 않는다', async (t) => {
    const request = await requestMockPreview(t, undefined, [], asViewer({}), measurements)
    const prompt = request.prompt
    assert.match(prompt, /Model gender constraint: Use one adult woman only/)
    assert.match(prompt, /No detailed body measurements were saved/)
    assert.match(prompt, /visibly wider relative to the saved height/)
    assert.doesNotMatch(prompt, /Critical garment-to-body fit|nominal(?:Waist|Hip|Thigh)EaseCm=/)
  })

  await t.test('상세 프로필은 각 부위의 실측과 옷 여유를 함께 반영한다', async (t) => {
    const body = asViewer({ waistCircumferenceCm: 80, hipCircumferenceCm: 110, thighCircumferenceCm: 67 })
    const request = await requestMockPreview(t, undefined, [], body, measurements)
    const prompt = request.prompt
    assert.match(prompt, /Body profile basis: measured regional silhouette/)
    assert.match(prompt, /Waist-to-hip circumference ratio=72\.7%/)
    assert.doesNotMatch(prompt, /preserve a broad waist and a rounded abdomen/)
    assert.match(prompt, /nominalWaistEaseCm=10.*waistVisualCue=moderate:/)
    assert.match(prompt, /nominalHipEaseCm=2.*hipVisualCue=close:/)
    assert.match(prompt, /nominalThighEaseCm=2.*thighVisualCue=close:/)
  })
})

test('앞이 열리는 코트에는 실측 보조 도식을 사진 뒤에 추가하고 이너 밑단을 바지 앞에 두도록 전달한다', async (t) => {
  const coat = {
    ...createPreviewItem('coat', 'outer', { frontOpeningStyle: 'buttons' }),
    name: '롱 코트', subcategory: '코트',
  }
  const request = await requestMockPreview(t, undefined, [coat], null, {
    top: { totalLengthCm: 70 }, coat: { totalLengthCm: 115 },
  })
  const prompt = request.prompt
  const images = request.images
  assert.equal(images.length, 4)
  assert.equal(request.quality, 'medium')
  assert.deepEqual(images.slice(0, 3).map((image) => image.image_url), [
    'https://wardrobe.example.test/top.png', 'https://wardrobe.example.test/bottom.png', 'https://wardrobe.example.test/coat.png',
  ])
  const diagramUrl = images[3]!.image_url
  assert.match(diagramUrl, /^data:image\/png;base64,/)
  const diagram = Buffer.from(diagramUrl.slice('data:image/png;base64,'.length), 'base64')
  assert.ok(diagram.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
  assert.match(prompt, /first 3 reference images exactly once/)
  assert.match(prompt, /Supplementary image 4 is a measured layer layout, not another garment reference/)
  assert.match(prompt, /Inner reference image 1 totalLengthCm=70; outer reference image 3 totalLengthCm=115/)
  assert.match(prompt, /resting naturally in front of the trousers/)
  assert.match(prompt, /No part of the inner hem may disappear into the trouser waistband/)
})

test('백팩은 등에 메고 벨트·목도리는 착용 액세서리로 구분한다', () => {
  const guide = getLookbookBagGuide([
    {name: '셔츠', category: 'top', subcategory: '셔츠'},
    {name: '레더 벨트', category: 'accessory', subcategory: '벨트'},
    {name: '캔틴 백팩', category: 'accessory', subcategory: '가방'},
    {name: '울 머플러', category: 'accessory', subcategory: '목도리'},
  ])
  assert.match(guide!, /Reference image 3 is a carried bag/)
  assert.match(guide!, /Wear this backpack naturally on the back/)
  assert.doesNotMatch(guide!, /Reference image [124] is a carried bag/)
  assert.match(guide!, /Bags are separate from worn accessories/)
  assert.equal(getLookbookBagGuide([{name: '벨트', category: 'accessory', subcategory: '벨트'}]), null)
})

test('가방의 사진을 AI 룩북 요청에 포함하고 손으로 드는 자세를 허용한다', async (t) => {
  const bag = {...createPreviewItem('bag', 'accessory'), name: '데일리 캔버스 백', subcategory: '가방'}
  const request = await requestMockPreview(t, undefined, [bag])
  const prompt = request.prompt
  assert.equal(request.images.length, 3)
  assert.match(prompt, /Reference image 3 is a carried bag/)
  assert.match(prompt, /Render each selected bag exactly once/)
  assert.match(prompt, /Allow one hand to hold a referenced bag handle/)
  assert.doesNotMatch(prompt, /No bag was selected/)
  assert.doesNotMatch(prompt, /both hands completely outside every pocket and away from the garments/)
})

test('세부 분류가 없을 때만 이름으로 머리와 눈에 착용하는 소품을 구분한다', () => {
  const item = { category: 'accessory' as const, name: '검정 비니' }
  assert.equal(getAccessoryRole(item), 'head')
  assert.equal(getAccessoryRole({ ...item, name: '울 머플러' }), 'neck')
  assert.equal(getAccessoryRole({ ...item, name: '레더 백팩' }), 'bag')
  assert.equal(getAccessoryRole({ ...item, category: 'other', subcategory: '안경·선글라스' }), 'eyewear')
  assert.equal(isLookbookPhotoAccessory({ ...item, subcategory: '모자' }), true)
  assert.equal(isLookbookPhotoAccessory({ ...item, name: '볼캡', subcategory: '기타' }), true)
  assert.equal(isLookbookPhotoAccessory({ ...item, subcategory: '벨트' }), false)
  assert.equal(isLookbookPhotoAccessory({ ...item, category: 'top', name: '모자 달린 후드' }), false)
})

test('목 아래 룩북은 비니와 안경을 보내지 않고 가방과 머플러의 참조 순서를 유지한다', async (t) => {
  const accessory = (id: string, subcategory: string) => ({
    ...createPreviewItem(id, 'accessory'), name: subcategory, subcategory,
  })
  const request = await requestMockPreview(t, undefined, [
    accessory('beanie', '비니'), accessory('bag', '가방'),
    accessory('glasses', '안경·선글라스'), accessory('scarf', '목도리'),
  ])
  assert.deepEqual(request.images.map(image => image.image_url), ['top', 'bottom', 'bag', 'scarf']
    .map(id => `https://wardrobe.example.test/${id}.png`))
  assert.match(request.prompt, /first 4 reference images exactly once/)
  assert.match(request.prompt, /Reference image 3 is a carried bag/)
  assert.doesNotMatch(request.prompt, /비니|안경/)
})

test('룩북에 벨트 참조 두 개를 전달하되 허리에는 하나만 표현하도록 지시한다', async (t) => {
  const firstBelt = { ...createPreviewItem('first-belt', 'accessory'), name: '검정 벨트', subcategory: '벨트' }
  const secondBelt = { ...createPreviewItem('second-belt', 'accessory'), name: '갈색 벨트', subcategory: '벨트' }
  const request = await requestMockPreview(t, undefined, [firstBelt, secondBelt])
  const prompt = request.prompt
  const images = request.images

  assert.deepEqual(images.slice(2).map((image) => image.image_url), [
    'https://wardrobe.example.test/first-belt.png', 'https://wardrobe.example.test/second-belt.png',
  ])
  assert.match(prompt, /subject to the worn-accessory rules below/)
  assert.match(prompt, /at most one belt at the waist, one scarf around the neck, and one matching pair of gloves/)
  assert.match(prompt, /use the first compatible reference in the listed order and omit the conflicting alternatives/)
  assert.match(prompt, /rings on different fingers/)
})

test('이미지 API의 빈 성공 응답은 중복 과금을 피하도록 자동 재생성하지 않는다', async (t) => {
  const items = [createPreviewItem('top', 'top'), createPreviewItem('bottom', 'bottom')]
  t.mock.method(userRepository, 'findViewerById', async () => null)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => [...items].reverse())
  t.mock.method(console, 'error', () => {})
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })

  let openAiRequestCount = 0
  t.mock.method(globalThis, 'fetch', async (url: unknown) => {
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    openAiRequestCount += 1
    if (openAiRequestCount === 1) return Response.json({ data: [] })
    return Response.json({
      data: [{ b64_json: Buffer.from('mock-preview').toString('base64') }],
    })
  })

  await assert.rejects(outfitPreviewService.generate('viewer', ['top', 'bottom']), /AI 룩북을 만들지 못했어요/)
  assert.equal(openAiRequestCount, 1)
})

test('실제 이미지 편집 요청에 참조 이미지별 시보리 판정과 원형 보존 규칙을 전달한다', async (t) => {
  const request = await requestMockPreview(t, {
    material: 'knit',
    texture: 'ribbed',
    ribbedCuffs: 'present',
    ribbedHem: 'absent',
    ribbedNeckline: 'unknown',
  })
  const prompt = request.prompt
  const garmentLines = prompt.split('\n').filter((line) => line.startsWith('참조 이미지'))
  const images = request.images

  assert.match(garmentLines[0]!, /참조 이미지 1.*그레이 니트.*ribbedCuffs=present, ribbedHem=absent, ribbedNeckline=unknown/)
  assert.match(garmentLines[1]!, /참조 이미지 2.*차콜 팬츠.*ribbedCuffs=unknown, ribbedHem=unknown, ribbedNeckline=unknown/)
  assert.equal(images.length, 2)
  assert.deepEqual(images.map((image) => image.image_url), [
    'https://wardrobe.example.test/top.png',
    'https://wardrobe.example.test/bottom.png',
  ])
  assert.match(prompt, /present signal.*preserve that region's reference band/)
  assert.match(prompt, /absent signal.*non-ribbed cuff or elastic finish, including any existing gathers/)
  assert.match(prompt, /Do not add a new ribbed band or unsupported gathering or cinching/)
  assert.match(prompt, /unknown signal.*neither present nor absent/)
  assert.match(prompt, /Preserve any clearly visible finish.*including visible ribbing/)
  assert.match(prompt, /do not invent ribbed bands in hidden, cropped or unclear regions/)
  assert.match(prompt, /Whole-garment ribbed texture is independent/)
  assert.match(prompt, /Keep the reference neckline shape, sleeve length and hem proportions unchanged/)
  assert.match(prompt, /material=knit, texture=ribbed/)
  assert.match(prompt, /Fabric surface preservation:.*hard garment-identity constraints/)
  assert.match(prompt, /do not homogenize different garments into generic smooth matte fabric/)
  assert.match(prompt, /Garment length and natural hem rule:.*mandatory garment proportion/)
  assert.match(prompt, /Keep every top fully untucked/)
  assert.match(
    prompt,
    /viewer's perspective \(image-left\).*same image-left orientation in every generation/,
  )
  assert.match(prompt, /Never turn or mirror the pose toward image-right/)
  assert.equal(request.quality, 'medium')
  assert.equal(request.output_format, 'png')
  assert.equal(request.output_compression, undefined)
})

test('기존 아이템의 누락·null·잘못된 판정은 골지 원단이어도 unknown으로 생성에 전달한다', async (t) => {
  const cases = [
    { name: '속성 없음', attributes: undefined },
    { name: '분석 없음', attributes: null },
    { name: '구버전 골지 원단', attributes: { material: 'knit', texture: 'ribbed' } },
    { name: 'nullable 필드', attributes: { ribbedCuffs: null, ribbedHem: null, ribbedNeckline: null } },
    { name: '잘못된 저장값', attributes: { ribbedCuffs: 'ribbed', ribbedHem: true, ribbedNeckline: 1 } },
  ]

  for (const example of cases) {
    await t.test(example.name, async (t) => {
      const request = await requestMockPreview(t, example.attributes)
      const garmentLine = request.prompt.split('\n').find((line) => line.startsWith('참조 이미지 1'))
      assert.match(garmentLine!, /ribbedCuffs=unknown, ribbedHem=unknown, ribbedNeckline=unknown/)
    })
  }
})

test('코트와 이너의 후속 컷은 겉옷을 열어 둔 채 각도만 바꾸는 지침을 한 번 요청한다', async (t) => {
  const previousUrl = 'https://lookbook.example.test/previous.png'
  const coat = createPreviewItem('coat', 'outer', { frontOpeningStyle: 'buttons' })
  const dress = createPreviewItem('dress', 'dress')
  let items = [createPreviewItem('top', 'top'), createPreviewItem('bottom', 'bottom'), coat]
  let previous: { deliveryUrl: string; metadata: object } | null = null
  let previousAvailable = true
  t.mock.method(userRepository, 'findViewerById', async () => null)
  t.mock.method(wardrobeRepository, 'findManyOwnedWithImagesByIds', async () => items)
  t.mock.method(imageRepository, 'findLatestGeneratedPreviewForItems', async (userId: string, ids: string[], style: string | null) => {
    assert.equal(userId, 'viewer')
    assert.deepEqual(ids, items.map(item => item.id))
    assert.equal(style, null)
    return previous as Awaited<ReturnType<typeof imageRepository.findLatestGeneratedPreviewForItems>>
  })
  const requests: CapturedImageRequest[] = []
  t.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
    if (url === previousUrl) {
      assert.equal(options?.method, 'HEAD')
      return new Response(null, { status: previousAvailable ? 200 : 404 })
    }
    assert.equal(url, 'https://api.openai.com/v1/images/edits')
    requests.push(readImageRequest(options))
    return Response.json({ data: [{ b64_json: 'fixture' }] })
  })
  const previousKey = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
  })
  const generate = () => outfitPreviewService.generate('viewer', items.map(item => item.id), null, { varyPreviousShot: true })

  assert.equal((await generate()).lookbookShotIndex, undefined)
  assert.match(requests[0]!.prompt, /same image-left orientation/)

  previous = { deliveryUrl: previousUrl, metadata: {} }
  assert.equal((await generate()).lookbookShotIndex, 1)
  for (const request of requests.slice(0, 2)) {
    const prompt = request.prompt
    assert.match(prompt, /wear it unfastened from collar to hem/)
    assert.match(prompt, /the inner layer is visible down to its own natural hem/)
    assert.match(prompt, /For pullovers and half-zips, keep their original construction/)
    assert.doesNotMatch(prompt, /Change the fastening|fastened outer layer may naturally hide/)
  }
  assert.match(requests[1]!.prompt, /straight-on front view/)
  assert.match(requests[1]!.prompt, /Use it only to vary the pose and camera angle. Do not copy its fastening/)
  assert.match(requests[1]!.prompt, /Supplementary image 4 is the previous lookbook shot/)
  assert.equal(requests[1]?.images.length, 4)
  assert.equal(requests[1]?.images[3]?.image_url, previousUrl)

  items = [dress]
  assert.equal((await generate()).lookbookShotIndex, 1)
  assert.match(requests[2]!.prompt, /straight-on front view/)
  assert.doesNotMatch(requests[2]!.prompt, /Change the fastening/)

  previous.metadata = { lookbookShotIndex: 1 }
  assert.equal((await generate()).lookbookShotIndex, 2)
  assert.match(requests[3]!.prompt, /toward image-right/)
  previousAvailable = false
  assert.equal((await generate()).lookbookShotIndex, 2)
  assert.equal(requests[4]?.images.length, 1)
  assert.doesNotMatch(requests[4]!.prompt, /previous lookbook shot/)
  assert.equal(requests.length, 5)
})
