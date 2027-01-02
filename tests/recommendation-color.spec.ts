import { confirmCredit, creditConfirmation } from './support/creditConfirmation'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

type ColorScheme = 'auto' | 'tone-on-tone' | 'tone-in-tone' | 'achromatic' | 'accent'

type RecommendationRequest = {
  query: string
  variables?: {
    input?: {
      date: string
      season: string
      colorScheme?: ColorScheme
    }
  }
}

for (const previousDayRepeatOnly of [false, true]) test(`전날 조합을 제외한 뒤 ${previousDayRepeatOnly ? '후보가 없으면 전날 코디를 열 수 있다' : '주가 바뀌어도 새 조합을 보여준다'}`, async ({ page, mockApi }) => {
  const date = '2026-11-23'
  const previousDate = '2026-11-22'
  await page.clock.setFixedTime(new Date(`${date}T03:00:00Z`))
  const previousTop = createWardrobeItem({ id: 'previous-top', name: '어제 추천 상의' })
  const shoes = createWardrobeItem({ id: 'shoes', name: '신발', category: 'shoes' })
  const nextTop = createWardrobeItem({ id: 'next-top', name: '새 추천 상의' })
  mockApi.wardrobeItems.push(previousTop, shoes, nextTop)
  mockApi.plannerEntries = [{
    date: previousDate, title: null, occasion: null, weatherSummary: null, temperatureC: null,
    outfit: { ...createOutfit(), plannerOnly: true },
  }]
  const previousRecommendation = {
    date: previousDate, season: 'spring', ready: true, headline: '어제 추천', summary: '어제 입을 코디',
    style: null, reasons: [], items: [previousTop, mockApi.wardrobeItems[1], shoes],
  }
  await page.addInitScript(({ previousDate, previousRecommendation }) => {
    window.localStorage.setItem(`closet:today-outfit-recommendation:v8:e2e-user:${previousDate}:spring:wardrobe`, JSON.stringify([{
      id: 'yesterday', date: previousDate, createdAt: `${previousDate}T01:00:00.000Z`,
      season: 'spring', style: null, variation: 0, recommendation: previousRecommendation,
    }]))
  }, { previousDate, previousRecommendation })
  const requested: string[][][] = []
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) { await route.fallback(); return }
    expect(variables.input.date).toBe(date)
    requested.push(variables.input.previousDayOutfitItemIds)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      ...previousRecommendation, date, previousDayRepeatOnly, ready: !previousDayRepeatOnly,
      combinationCount: previousDayRepeatOnly ? 0 : 1,
      headline: previousDayRepeatOnly ? '전날과 다른 코디를 찾지 못했어요' : '오늘의 새 조합',
      items: previousDayRepeatOnly ? [] : [nextTop, mockApi.wardrobeItems[1]], profileSummary: [], model: 'fixture',
      source: 'fallback', colorSchemeApplied: true, weather: null,
    } } } })
  })
  await page.goto('/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await sheet.getByRole('button', { name: '계절 선택', exact: true }).click()
  await sheet.getByRole('button', { name: '봄', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  if (previousDayRepeatOnly) {
    await expect(sheet.getByText('전날과 다른 코디를 찾지 못했어요', { exact: true })).toBeVisible()
    await sheet.getByRole('link', { name: '전날 코디 보기' }).click()
    await expect(page).toHaveURL(new RegExp(`/plan/${previousDate}$`))
  } else {
    await expect(sheet.getByText('오늘의 새 조합', { exact: true })).toBeVisible()
  }
  expect(requested).toEqual([[['item-1', 'item-2'], ['item-2', 'previous-top']]])
})

test('기준 코트에서 사용권 확인을 취소하면 요청하지 않고 새 추천 시 본 코디와 최근 신발을 전달한다', async ({ page, mockApi }) => {
  const coat = createWardrobeItem({ id: 'duke-coat', name: '듀크 코트', category: 'outer', seasons: ['autumn'] })
  const pants = createWardrobeItem({ id: 'jeans', name: '데님', category: 'bottom' })
  const tops = ['니트', '셔츠', '가디건'].map((name, index) => createWardrobeItem({ id: `top-${index}`, name }))
  const shoes = ['더비', '스니커즈', '부츠'].map((name, index) => createWardrobeItem({ id: `shoe-${index}`, name, category: 'shoes' }))
  mockApi.wardrobeItems.push(coat, pants, ...tops, ...shoes)
  const requests: Array<{ date: string; season: string; baseItemId: string; colorScheme: string; seenOutfitItemIds?: string[][]; recentShoeItemIds?: string[] }> = []
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) { await route.fallback(); return }
    const index = requests.length
    const input = variables.input as (typeof requests)[number]
    requests.push(input)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date: input.date, season: input.season, ready: true, combinationCount: 3 - index, style: null,
      headline: `듀크 코트 추천 ${index + 1}`, summary: '선택한 옷에 맞는 조합이에요.',
      colorSchemeApplied: true, items: [coat, pants, tops[index], shoes[index]], reasons: ['푸른 계열을 맞췄어요.'],
      profileSummary: [], model: 'fixture', source: 'fallback', weather: null,
    } } } })
  })
  await page.goto('/closet')
  await page.getByRole('button', { name: '듀크 코트 옷 상세 보기' }).click()
  await page.getByRole('dialog', { name: '옷 빠른 보기' }).getByRole('button', { name: '상세 보기', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '이 옷으로 AI 코디 추천' })
  const requestForCoat = () => page.getByRole('button', { name: '이 옷으로 코디 추천', exact: true }).click()

  await requestForCoat()
  await expect(creditConfirmation(page, 'recommendation')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(creditConfirmation(page, 'recommendation')).toHaveCount(0)
  await expect(sheet).toHaveCount(0)
  expect(requests).toHaveLength(0)
  await requestForCoat()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '듀크 코트 추천 1' })).toBeVisible()
  await sheet.getByRole('button', { name: '다른 추천', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '듀크 코트 추천 2' })).toBeVisible()
  await sheet.getByRole('button', { name: 'AI 코디 추천 닫기' }).click()
  await requestForCoat()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '듀크 코트 추천 3' })).toBeVisible()

  expect(requests.map(({ baseItemId, season, colorScheme }) => [baseItemId, season, colorScheme]))
    .toEqual(Array(3).fill(['duke-coat', 'autumn', 'auto']))
  expect(requests.map(({ seenOutfitItemIds }) => seenOutfitItemIds)).toEqual([
    undefined, [['duke-coat', 'jeans', 'top-0']], [['duke-coat', 'jeans', 'top-0'], ['duke-coat', 'jeans', 'top-1']],
  ])
  expect(requests.map(({ recentShoeItemIds }) => recentShoeItemIds)).toEqual([undefined, ['shoe-0'], ['shoe-1', 'shoe-0']])
})

test('여러 계절이 등록된 기준 옷은 고른 계절로 추천하고 결과에서 계절을 바꿀 수 있다', async ({ page, context, mockApi }, testInfo) => {
  const date = '2026-03-02'
  await page.clock.setFixedTime(new Date(`${date}T03:00:00Z`))
  await page.setViewportSize({ width: 390, height: 844 })
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 37.57, longitude: 126.98 })

  const coat = createWardrobeItem({ id: 'multi-season-coat', name: '간절기 코트', category: 'outer', seasons: ['autumn', 'winter', 'spring'] })
  const autumnTop = createWardrobeItem({ id: 'autumn-shirt', name: '가을 셔츠', seasons: ['autumn'] })
  const winterTop = createWardrobeItem({ id: 'winter-knit', name: '겨울 니트', seasons: ['winter'] })
  const pants = createWardrobeItem({ id: 'seasonal-pants', name: '데님', category: 'bottom', seasons: ['autumn', 'winter'] })
  mockApi.wardrobeItems.push(coat, autumnTop, winterTop, pants)
  const recommendationInputs: unknown[] = []
  let forecastRequests = 0
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      forecastRequests += 1
      await route.fulfill({ json: { errors: [{ message: '예보를 확인하지 못했어요.' }] } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      const input = variables.input
      recommendationInputs.push(input)
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, colorScheme: input.colorScheme, weather: null,
        ready: true, combinationCount: 1, headline: `간절기 코트 추천 ${recommendationInputs.length}`,
        summary: '선택한 옷에 어울려요.', colorSchemeApplied: true,
        items: [coat, pants, input.season === 'winter' ? winterTop : autumnTop], reasons: [],
        profileSummary: [], style: null, source: 'fallback', model: null,
      } } } })
    } else {
      await route.fallback()
    }
  })

  await page.goto('/closet')
  await page.getByRole('button', { name: '간절기 코트 옷 상세 보기' }).click()
  await page.getByRole('dialog', { name: '옷 빠른 보기' }).getByRole('button', { name: '상세 보기', exact: true }).click()
  await page.getByRole('button', { name: '이 옷으로 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '이 옷으로 AI 코디 추천' })
  await expect(sheet.getByText('선택한 옷에 등록된 계절을 골라주세요.')).toBeVisible()
  for (const season of ['봄', '가을', '겨울']) {
    await expect(sheet.getByRole('button', { name: season, exact: true })).toBeVisible()
  }
  await expect(sheet.getByRole('button', { name: /여름|현재 날씨로 받기/ })).toHaveCount(0)
  expect(recommendationInputs).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('base-item-season-selection.png'), animations: 'disabled' })
  await sheet.getByRole('button', { name: '가을', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '간절기 코트 추천 1' })).toBeVisible()
  await sheet.getByRole('button', { name: '뒤로가기', exact: true }).click()
  await sheet.getByRole('button', { name: '겨울', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '간절기 코트 추천 2' })).toBeVisible()

  expect(forecastRequests).toBe(0)
  expect(recommendationInputs).toEqual(['autumn', 'winter'].map((season) => expect.objectContaining({
    date, baseItemId: coat.id, season, colorScheme: 'auto',
  })))
  for (const input of recommendationInputs) expect(input).not.toHaveProperty('weather')
})

for (const viewport of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
]) {
  for (const structured of [true, false]) test(`${viewport.name} ${structured ? '선정 기준' : '기존 설명'}: 계절을 고르면 색감 단계 없이 추천 결과를 열고 설명을 본다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'knit', name: '울리 칼라 니트 아이보리', category: 'top', colorHex: '#F6EEDC', colorMode: 'solid' }),
      createWardrobeItem({ id: 'skirt', name: '랩 플리츠 스커트 차콜', category: 'bottom', colorHex: '#353639', colorMode: 'solid' }),
    ]
    const browserErrors: string[] = []
    page.on('pageerror', (error) => browserErrors.push(error.message))
    const requests: RecommendationRequest[] = []
    await page.route('**/graphql', async (route) => {
      const request = route.request().postDataJSON() as RecommendationRequest
      if (!request.query.includes('query TodayOutfitRecommendation')) { await route.fallback(); return }
      requests.push(request)
      const input = request.variables!.input!
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, ready: true, combinationCount: 2,
        headline: '니트 중심 코디', summary: '밝은 상의와 짙은 하의의 대비',
        selectionCriteria: structured ? [
          { label: '계절', value: '봄', itemIds: [] },
          { label: '배색', value: '상하의 명도 대비', itemIds: [] },
          { label: '배색', value: '상의보다 어두운 색', itemIds: ['skirt'] },
        ] : null,
        style: null, colorSchemeApplied: true, items: mockApi.wardrobeItems,
        reasons: ['울리 칼라 니트 아이보리 × 랩 플리츠 스커트 차콜', '몸에 맞는 상의와 여유 있는 하의'],
        profileSummary: [], model: 'fixture', source: 'fallback', weather: null,
      } } } })
    })

    await page.goto('/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    await expect(sheet).toHaveAttribute('data-stage', 'intro')
    const introHeight = (await sheet.boundingBox())!.height
    expect(introHeight).toBeCloseTo(Math.min(41 * 16, viewport.height * 0.92), 0)
    await sheet.getByRole('button', { name: '계절 선택', exact: true }).click()
    await expect(sheet).toHaveAttribute('data-stage', 'season')
    expect((await sheet.boundingBox())!.height).toBeCloseTo(introHeight, 0)
    await sheet.getByRole('button', { name: '봄', exact: true }).click()
    await confirmCredit(page, 'recommendation')
    await expect(sheet.getByRole('heading', { name: '니트 중심 코디' })).toBeVisible()
    const resultHeight = (await sheet.boundingBox())!.height
    expect(resultHeight).toBeCloseTo(introHeight, 0)
    await expect(sheet.getByRole('button', { name: /톤온톤|톤인톤|무채색/ })).toHaveCount(0)
    expect(requests.map(({ variables }) => [variables!.input!.season, variables!.input!.colorScheme])).toEqual([['spring', 'auto']])
    await expect(sheet.getByRole('button', { name: '다른 추천' })).toBeInViewport({ ratio: 0.95 })
    await expect(sheet.getByRole('button', { name: '오늘 일정에 담기' })).toBeInViewport({ ratio: 0.95 })
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-recommendation-result.png`), animations: 'disabled' })
    await sheet.getByRole('button', { name: '설명 전체 보기' }).click()
    const explanation = page.getByRole('dialog', { name: '이 조합을 추천한 이유' })
    if (structured) {
      expect(requests[0].query).toMatch(/selectionCriteria\s*\{\s*label value itemIds/)
      await expect(explanation.locator('dt')).toHaveText(['계절', '배색'])
      await expect(explanation.locator('dd')).toHaveText(['봄', '상하의 명도 대비'])
      await expect(explanation.locator('li strong')).toHaveText(['랩 플리츠 스커트 차콜'])
      await expect(explanation.locator('li').first()).toContainText('상의보다 어두운 색')
      await expect(explanation.getByText('몸에 맞는 상의와 여유 있는 하의')).toHaveCount(0)
      await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-criteria.png`), animations: 'disabled' })
    } else {
      const pair = explanation.getByRole('group', { name: '비교한 옷' })
      await expect(pair.locator('figcaption')).toHaveText(['울리 칼라 니트 아이보리', '랩 플리츠 스커트 차콜'])
      await expect(pair.locator('figcaption span').first()).toHaveCSS('background-color', 'rgb(246, 238, 220)')
      await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-color-pair.png`), animations: 'disabled' })
      await expect(explanation.getByText('몸에 맞는 상의와 여유 있는 하의')).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(browserErrors).toEqual([])
  })
}

test('옷 정보를 바꾼 뒤 다시 추천받으면 이전 기록 대신 갱신된 옷으로 조회한다', async ({ page, mockApi }) => {
  let recommendationCalls = 0
  let canceledCalls = 0
  page.on('requestfailed', (request) => {
    if (request.postData()?.includes('query TodayOutfitRecommendation') && request.failure()?.errorText === 'net::ERR_ABORTED') canceledCalls += 1
  })
  await page.route('**/graphql', async (route) => {
    const request = route.request().postDataJSON()
    if (!request.query.includes('query TodayOutfitRecommendation')) {
      await route.fallback()
      return
    }
    recommendationCalls += 1
    mockApi.operations.push('TodayOutfitRecommendation')
    const input = request.variables.input
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(route.request().frame().url()).origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ data: { todayOutfitRecommendation: {
      date: input.date, season: input.season, ready: true, style: null,
      headline: `${mockApi.wardrobeItems[0].name} 중심 코디`, summary: '현재 옷장 정보로 추천했어요.',
      colorSchemeApplied: true, items: mockApi.wardrobeItems, reasons: ['상하의를 함께 골랐어요.'], profileSummary: [], model: 'e2e-mock', source: 'fallback', weather: null,
    } } }) })
  })
  const openRecommendation = async () => {
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    await page.getByRole('button', { name: '계절 선택', exact: true }).click()
    await page.getByRole('button', { name: '봄', exact: true }).click()
    await confirmCredit(page, 'recommendation')
  }
  await page.goto('/plan')
  await openRecommendation()
  await expect(page.getByRole('heading', { name: '테스트 셔츠 중심 코디', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'AI 코디 추천 닫기' }).click()
  await page.getByRole('link', { name: '옷장', exact: true }).click()
  await page.getByRole('button', { name: '테스트 셔츠 옷 상세 보기' }).click()
  await page.getByRole('dialog', { name: '옷 빠른 보기' }).getByRole('button', { name: '상세 보기', exact: true }).click()
  await page.getByRole('button', { name: '옷 정보 수정' }).click()
  const edit = page.getByRole('dialog', { name: '옷 정보 수정' })
  await edit.getByRole('textbox', { name: '아이템 이름' }).fill('바뀐 셔츠')
  await edit.getByRole('button', { name: '변경사항 저장' }).click()
  await expect(edit).toHaveCount(0)
  await page.getByRole('button', { name: '내 옷장으로 돌아가기' }).click()
  await page.getByRole('link', { name: '플래너', exact: true }).click()
  await openRecommendation()
  await expect(page.getByRole('heading', { name: '바뀐 셔츠 중심 코디', exact: true })).toBeVisible()
  expect(recommendationCalls - canceledCalls).toBe(2)
})


for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 가능한 조합이 하나면 불필요한 재추천을 막는다`, async ({ page, mockApi }) => {
    await page.setViewportSize(viewport)
    await page.route('**/graphql', async (route) => {
      const request = route.request().postDataJSON()
      if (!request.query.includes('query TodayOutfitRecommendation')) {
        await route.fallback()
        return
      }
      mockApi.operations.push('TodayOutfitRecommendation')
      const input = request.variables.input
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(route.request().frame().url()).origin, 'access-control-allow-credentials': 'true' }, body: JSON.stringify({ data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, ready: true, combinationCount: 1, style: null,
        headline: '함께 입을 수 있는 코디', summary: '지금 조건으로 고를 수 있는 조합이에요.',
        colorSchemeApplied: true, items: mockApi.wardrobeItems, reasons: ['상하의를 함께 골랐어요.'], profileSummary: [], model: 'e2e-mock', source: 'fallback', weather: null,
      } } }) })
    })
    await page.goto('/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    await page.getByRole('button', { name: '계절 선택', exact: true }).click()
    await page.getByRole('button', { name: '봄', exact: true }).click()
    await confirmCredit(page, 'recommendation')
    await expect(page.getByText('다른 조합이 없어요.')).toBeVisible()
    await expect(page.getByRole('button', { name: /다른 추천/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '오늘 일정에 담기', exact: true })).toBeEnabled()
  })
}

for (const { width, missing } of [{ width: 360 }, { width: 390 }, { width: 1440 }, { width: 390, missing: true }]) {
  test(`${width}px: 스타일링 포인트${missing ? '가 없으면 설명을 생략한다' : '를 사진 아래와 기록에 표시한다'}`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 360 ? 640 : width === 390 ? 844 : 900 })
    const stylingPoint = '네이비 재킷과 흰 셔츠로 단정하게 시작하고, 아래에는 와이드 데님을 매치해 격식을 조금 덜었습니다. 셔츠를 데님 안에 넣고 재킷을 열어 입으면 넉넉한 바지의 실루엣이 잘 드러납니다. 신발은 재킷과 잘 어울리는 브라운 로퍼로 마무리했습니다.'
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'shirt', name: '화이트 셔츠', colorName: '화이트', colorHex: '#eeeae0' }),
      createWardrobeItem({ id: 'jeans', name: '와이드 데님', category: 'bottom', subcategory: '데님', colorName: '블루', colorHex: '#53708c' }),
      createWardrobeItem({ id: 'blazer', name: '네이비 재킷', category: 'outer', subcategory: '재킷' }),
      createWardrobeItem({ id: 'loafers', name: '브라운 로퍼', category: 'shoes', subcategory: '로퍼', colorName: '브라운', colorHex: '#513933' }),
    ]
    const requests: RecommendationRequest[] = []
    await page.route('**/graphql', async route => {
      const request = route.request().postDataJSON() as RecommendationRequest
      if (!request.query.includes('query TodayOutfitRecommendation')) return route.fallback()
      requests.push(request)
      const input = request.variables!.input!
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, ready: true, combinationCount: 2,
        headline: '네이비 재킷 중심 코디', summary: '기존 요약', reasons: ['기존 이유'],
        selectionCriteria: [{ label: '계절', value: '봄', itemIds: [] }], stylingPoint: missing ? null : stylingPoint,
        style: null, colorSchemeApplied: true, items: mockApi.wardrobeItems,
        profileSummary: [], model: 'fixture', source: 'ai', weather: null,
      } } } })
    })
    await page.goto('/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    await sheet.getByRole('button', { name: '계절 선택', exact: true }).click()
    await sheet.getByRole('button', { name: '봄', exact: true }).click()
    await confirmCredit(page, 'recommendation')
    if (missing) {
      await expect(sheet.getByRole('heading', { name: '네이비 재킷 중심 코디' })).toBeVisible()
      await expect(sheet.getByText(/스타일링 포인트|기존 요약|기존 이유|설명 전체 보기/)).toHaveCount(0)
      await sheet.getByRole('button', { name: '추천 기록 보기' }).click()
      await page.getByRole('button', { name: /네이비 재킷 중심 코디 추천 설명 열기/ }).click()
      await expect(page.getByRole('dialog', { name: '오늘의 추천 코디 상세' })).toBeVisible()
      await page.getByRole('button', { name: '추천 기록으로 돌아가기' }).click()
      await expect(page.getByRole('dialog', { name: '추천 기록', exact: true })).toBeVisible()
      expect(requests).toHaveLength(1)
      return
    }
    await expect(sheet.getByRole('heading', { name: '스타일링 포인트' })).toBeVisible()
    expect(requests[0].query).toContain('stylingPoint')
    await expect(sheet.getByText(/기존 요약|기존 이유|설명 전체 보기/)).toHaveCount(0)
    await expect(sheet.getByText(stylingPoint)).toBeVisible()
    await expect(sheet.getByRole('button', { name: '오늘 일정에 담기' })).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath(`style-${width}.png`), animations: 'disabled' })
    await sheet.getByText(stylingPoint).scrollIntoViewIfNeeded()
    await expect(sheet.getByText(stylingPoint)).toBeInViewport({ ratio: 0.98 })
    await sheet.getByRole('button', { name: '추천 기록 보기' }).click()
    await page.getByRole('button', { name: /네이비 재킷 중심 코디 추천 설명 열기/ }).click()
    await expect(page.getByRole('dialog', { name: '스타일링 포인트' }).getByText(stylingPoint)).toBeVisible()
    expect(requests).toHaveLength(1)
  })
}
