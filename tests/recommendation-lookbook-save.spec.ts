import { confirmCredit } from './support/creditConfirmation'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

test('오늘 날씨 추천으로 일정을 바꾼 뒤 코디북 이름·스타일·계절을 저장한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: 'granted' }, capabilities: [] }),
      getCurrentLocation: async () => ({ status: 'available', latitude: 37.57, longitude: 126.98, accuracy: 100 }),
    } as unknown as NonNullable<Window['ClosetNative']>
  })
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
  const planned = createOutfit({ name: '이미 정해둔 코디' })
  const recommendedItems = [...mockApi.wardrobeItems]
  const spare = createWardrobeItem({ id: 'book-bottom', name: '코디북용 데님', category: 'bottom' })
  mockApi.wardrobeItems.push(spare)
  mockApi.outfits = []
  mockApi.plannerEntries = [{
    date: today, title: planned.name, occasion: null, temperatureC: null, weatherSummary: null,
    outfit: { ...planned, plannerOnly: true },
  }]
  const thermalContext = { revision: 'save-lookbook-test', direction: 'neutral', strength: 0, sampleCount: 0 }
  let recommendationRequests = 0
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      await route.fulfill({ json: { data: { weatherForecast: {
        date: variables.input.date, temperatureC: 21, meanTemperatureC: 18, minTemperatureC: 14, maxTemperatureC: 23, apparentTemperatureC: 20,
        weatherCode: 0, precipitationProbability: 0, recommendedSeason: 'spring', summary: '맑음', source: 'open-meteo',
        expiresAt: new Date(Date.now() + 600_000).toISOString(), attribution: 'Open-Meteo', attributionUrl: 'https://open-meteo.com/',
      } } } })
    } else if (query.includes('query ThermalRecommendationContext')) {
      await route.fulfill({ json: { data: { thermalRecommendationContext: thermalContext } } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      const { date, season, colorScheme, weather } = variables.input
      recommendationRequests += 1
      expect(colorScheme).toBe('auto')
      expect(weather.meanTemperatureC).toBe(18)
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date, season, colorScheme, colorSchemeApplied: true, ready: true,
        headline: '맑은 날의 추천 코디', summary: '오늘 기온에 맞춰 골랐어요.',
        items: recommendedItems, reasons: [], profileSummary: [], style: null,
        source: 'fallback', model: null, thermalContext, weather,
      } } } })
    } else await route.fallback()
  })

  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 변경', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await sheet.getByRole('button', { name: '오늘 날씨로 바로 추천', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '맑은 날의 추천 코디' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: '코디북에 저장', exact: true })).toBeEnabled()
  await sheet.getByRole('button', { name: '오늘 코디 바꾸기', exact: true }).click()
  const offer = page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' })
  await expect(offer).toBeVisible()
  expect(mockApi.plannerEntries[0]).toMatchObject({ date: today, title: '맑은 날의 추천 코디' })
  expect(mockApi.outfits).toHaveLength(0)
  await page.screenshot({ path: testInfo.outputPath('recommendation-lookbook-offer.png'), animations: 'disabled' })
  await offer.getByRole('button', { name: '코디북에 추가', exact: true }).click()
  const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
  await expect(save.getByRole('textbox', { name: '코디 이름' })).toHaveValue('맑은 날의 추천 코디')
  await save.getByRole('textbox', { name: '코디 이름' }).fill('날씨 보고 저장한 코디')
  await save.getByRole('button', { name: '미니멀', exact: true }).click()
  const seasons = save.getByRole('group', { name: '입을 계절' })
  await expect(seasons.getByRole('button', { name: '봄', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await seasons.getByRole('button', { name: '봄', exact: true }).click()
  await seasons.getByRole('button', { name: '가을', exact: true }).click()
  await save.getByRole('button', { name: '새 코디 스타일 추가' }).click()
  const style = page.getByRole('dialog', { name: '새 스타일 추가' })
  await style.getByRole('textbox').press('Escape')
  await expect(style).toHaveCount(0)
  await save.getByRole('button', { name: '코디 수정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '코디북에 추가할 코디 수정' })
  await editor.getByRole('button', { name: /하의 아이템 바꾸기/ }).click()
  await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
  await page.getByRole('dialog', { name: '하의 옷 선택' }).getByRole('button', { name: /코디북용 데님/ }).click()
  await editor.getByRole('button', { name: '코디 저장하기', exact: true }).click()
  await expect(save.getByRole('textbox', { name: '코디 이름' })).toHaveValue('날씨 보고 저장한 코디')
  await page.screenshot({ path: testInfo.outputPath('recommendation-lookbook-info.png'), animations: 'disabled' })
  await save.getByRole('button', { name: '코디북에 저장', exact: true }).click()
  await expect(save).toHaveCount(0)
  await expect(sheet).toHaveCount(0)
  expect(mockApi.outfits).toHaveLength(1)
  expect(mockApi.outfits[0]).toMatchObject({ name: '날씨 보고 저장한 코디', style: 'minimal', seasons: ['autumn'] })
  expect(mockApi.outfits[0].items.map((item) => item.wardrobeItemId)).toEqual([recommendedItems[0].id, spare.id])
  expect(mockApi.plannerEntries[0].outfit?.items.map((item) => item.wardrobeItemId)).toEqual(recommendedItems.map((item) => item.id))
  expect(mockApi.plannerEntries[0].title).toBe('맑은 날의 추천 코디')
  expect(mockApi.operations.filter((item) => item === 'SetDirectPlannerEntry')).toHaveLength(1)
  expect(mockApi.operations).not.toContain('StartOutfitPreview')
  expect(recommendationRequests).toBe(1)
})

test('추천 상세의 공통 보드에서 바꾼 옷과 레이어를 날짜 코디와 코디북에 저장한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const originalItems = [...mockApi.wardrobeItems]
  const pants = createWardrobeItem({ id: 'another-bottom', name: '추천 코디에 바꿀 바지', category: 'bottom' })
  const inner = createWardrobeItem({ id: 'base-top', name: '이너 티셔츠' })
  const jacket = createWardrobeItem({ id: 'dual-layer-jacket', name: '겸용 재킷', category: 'outer', additionalCategories: ['midlayer'] })
  mockApi.wardrobeItems.push(pants, inner, jacket)
  mockApi.outfits = []
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) {
      await route.fallback()
      return
    }
    const { date, season, colorScheme } = variables.input
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date, season, colorScheme, colorSchemeApplied: true, ready: true,
      headline: '편집할 추천 코디', summary: '옷장에서 골랐어요.', items: originalItems,
      reasons: [], profileSummary: [], style: null, source: 'fallback', model: null, weather: null,
    } } } })
  })

  await page.goto('/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await sheet.getByRole('button', { name: '조건 바꾸기', exact: true }).click()
  await sheet.getByRole('button', { name: '봄', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await sheet.getByRole('button', { name: '추천 코디 구성 변경하기' }).click()

  const detail = page.getByRole('dialog', { name: '오늘의 추천 코디 상세' })
  await detail.getByRole('button', { name: /하의 아이템 바꾸기/ }).click()
  await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '하의 옷 선택' })
  await picker.getByRole('button', { name: /추천 코디에 바꿀 바지/ }).click()
  await expect(picker).toHaveCount(0)
  await detail.getByRole('button', { name: '받쳐 입는 옷 추가' }).click()
  const basePicker = page.getByRole('dialog', { name: '받쳐 입는 옷 선택' })
  await basePicker.getByRole('button', { name: /이너 티셔츠/ }).click()
  await basePicker.getByRole('button', { name: '1개 선택 완료' }).click()
  await detail.getByRole('button', { name: '중간 아우터 아이템 고르기', exact: true }).click()
  await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
  const layerPicker = page.getByRole('dialog', { name: '중간 아우터 옷 선택' })
  await layerPicker.getByRole('button', { name: /겸용 재킷/ }).click()
  await expect(layerPicker).toHaveCount(0)
  await detail.getByRole('heading', { name: '편집할 추천 코디', exact: true }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('recommendation-edit-board.png'), animations: 'disabled' })
  await expect(detail.getByRole('button', { name: 'AI 룩북 만들기' })).toBeVisible()
  await expect(detail.getByRole('button', { name: '코디북에 저장', exact: true })).toBeEnabled()
  await detail.getByRole('button', { name: '코디북에 저장', exact: true }).click()
  const directSave = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
  await expect(directSave.getByRole('textbox', { name: '코디 이름' })).toHaveValue('편집할 추천 코디')
  await directSave.getByRole('button', { name: '돌아가기' }).click()
  await expect(detail.getByRole('button', { name: '코디북에 저장', exact: true })).toBeFocused()
  expect(mockApi.operations).not.toContain('SetDirectPlannerEntry')
  const plannerSave = page.waitForRequest((request) => request.postData()?.includes('mutation SetDirectPlannerEntry(') ?? false)
  await detail.getByRole('button', { name: '오늘 일정에 추가', exact: true }).click()
  const offer = page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' })
  await expect(offer).toBeVisible()
  const layers = [
    expect.objectContaining({ wardrobeItemId: inner.id, layerOrder: 0, isBaseLayer: true }),
    expect.objectContaining({ wardrobeItemId: originalItems[0].id, layerOrder: 1 }),
    expect.objectContaining({ wardrobeItemId: pants.id, layerOrder: 2 }),
    expect.objectContaining({ wardrobeItemId: jacket.id, layerOrder: 3, slot: 'midlayer' }),
  ]
  expect((await plannerSave).postDataJSON().variables.input.items).toEqual(layers)
  expect(mockApi.plannerEntries[0].outfit?.items.map((item, layerOrder) => ({ ...item, layerOrder }))).toEqual(layers)
  await offer.getByRole('button', { name: '코디북에 추가', exact: true }).click()
  const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
  await expect(save).toBeVisible()
  await save.getByRole('button', { name: '코디북에 저장', exact: true }).click()
  await expect(detail).toHaveCount(0)
  expect(mockApi.outfits[0].items).toEqual(layers)
})

for (const width of [390, 1440]) {
  test(`추천을 일정 변경 없이 코디북에 저장한다 (${width}px)`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    mockApi.outfits = []
    const entries = structuredClone(mockApi.plannerEntries)
    let requests = 0
    await page.route('**/graphql', async (route) => {
      const { query, variables } = route.request().postDataJSON()
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      requests++
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        ...variables.input, colorSchemeApplied: true, ready: true, headline: '겨울 출근룩',
        summary: '따뜻한 조합이에요.', items: mockApi.wardrobeItems, reasons: [], profileSummary: [],
        style: null, source: 'fallback', model: null, weather: null,
      } } } })
    })
    await page.goto('/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    await sheet.getByRole('button', { name: '조건 바꾸기', exact: true }).click()
    await sheet.getByRole('button', { name: '겨울', exact: true }).click()
    await confirmCredit(page, 'recommendation')
    const open = sheet.getByRole('button', { name: '코디북에 저장', exact: true })
    await expect(open).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath('direct.png'), animations: 'disabled' })
    await open.click()
    const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
    const name = save.getByRole('textbox', { name: '코디 이름' })
    await expect(name).toHaveValue('겨울 출근룩')
    await name.fill('나의 겨울 코디')
    const submit = save.getByRole('button', { name: '코디북에 저장', exact: true })
    if (width === 390) {
      // 모바일 키보드가 레이아웃 크기는 유지한 채 보이는 영역만 바꾸는 상황이다.
      await page.evaluate(() => {
        const viewport = window.visualViewport!
        Object.defineProperties(viewport, { height: { value: 395 }, offsetTop: { value: 50 } })
        viewport.dispatchEvent(new Event('resize'))
      })
      await expect(save).toHaveCSS('height', '395px')
      await save.evaluate(async node => {
        await Promise.all(node.getAnimations({ subtree: true }).map(animation => animation.finished))
      })
      for (const field of [name, submit]) {
        const box = await field.boundingBox()
        expect(box!.y).toBeGreaterThanOrEqual(50)
        expect(box!.y + box!.height).toBeLessThanOrEqual(445)
      }
      await page.screenshot({ path: testInfo.outputPath('keyboard.png'), clip: { x: 0, y: 50, width, height: 395 }, animations: 'disabled' })
    }
    await submit.click()
    await expect(save).toHaveCount(0)
    await expect(open).toBeFocused()
    expect(mockApi.outfits).toHaveLength(1)
    expect(mockApi.outfits[0]).toMatchObject({ name: '나의 겨울 코디', seasons: ['winter'] })
    expect(mockApi.plannerEntries).toEqual(entries)
    expect(requests).toBe(1)
    expect(mockApi.operations).not.toContain('SetDirectPlannerEntry')
    expect(mockApi.operations).not.toContain('StartOutfitPreview')
  })
}
