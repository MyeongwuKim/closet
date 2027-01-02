import { confirmCredit } from './support/creditConfirmation'
import { createWardrobeItem, expect, test } from './support/fixture'

test('날씨 추천을 닫았다 다시 요청하면 같은 날짜의 앞선 조합을 제외한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: 'granted' }, capabilities: [] }),
      getCurrentLocation: async () => ({ status: 'available', latitude: 37.57, longitude: 126.98, accuracy: 100 }),
    } as unknown as NonNullable<Window['ClosetNative']>
  })
  const [firstTop, bottom] = mockApi.wardrobeItems
  const secondTop = createWardrobeItem({ id: 'alternate-top', name: '다른 이너', category: 'top' })
  const outer = createWardrobeItem({ id: 'same-outer', name: '같은 자켓', category: 'outer' })
  mockApi.wardrobeItems.push(secondTop, outer)
  const exclusions: unknown[] = []
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      await route.fulfill({ json: { data: { weatherForecast: {
        date: variables.input.date, temperatureC: 16, apparentTemperatureC: 15,
        weatherCode: 0, precipitationProbability: 0, recommendedSeason: 'autumn', summary: '맑음',
        source: 'open-meteo', attribution: 'Open-Meteo', attributionUrl: 'https://open-meteo.com/',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      } } } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      const input = variables.input
      exclusions.push(input.seenOutfitItemIds)
      const attempt = exclusions.length
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, ready: attempt <= 2, combinationCount: Math.max(3 - attempt, 0),
        seenOutfitsOnly: attempt > 2, headline: attempt > 2 ? '새로운 코디를 더 찾지 못했어요' : `날씨 추천 ${attempt}`,
        summary: '현재 날씨에 맞는 코디예요.', style: null, colorSchemeApplied: true,
        items: attempt > 2 ? [] : [attempt === 1 ? firstTop : secondTop, bottom, outer],
        reasons: [], profileSummary: [], source: 'fallback', model: 'fixture', weather: input.weather,
      } } } })
    } else await route.fallback()
  })
  await page.goto('/#/plan')
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  for (const attempt of [1, 2, 3]) {
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    await sheet.getByRole('button', { name: '오늘 날씨로 바로 추천', exact: true }).click()
    await confirmCredit(page, 'recommendation')
    const title = attempt === 3 ? '새로운 코디를 더 찾지 못했어요' : `날씨 추천 ${attempt}`
    await expect(sheet.getByRole('heading', { name: title, exact: true })).toBeVisible()
    if (attempt < 3) await page.keyboard.press('Escape')
  }
  expect(exclusions).toEqual([undefined, [[firstTop.id, bottom.id, outer.id].sort()], [
    [secondTop.id, bottom.id, outer.id].sort(), [firstTop.id, bottom.id, outer.id].sort(),
  ]])
  await sheet.getByRole('button', { name: '이전 추천 보기', exact: true }).click()
  await expect(page.getByRole('heading', { name: '추천 기록', exact: true })).toBeVisible()
  const history = page.getByRole('dialog', { name: '추천 기록' })
  const viewButton = history.getByRole('button', { name: /^(카드로 보기|목록 보기)$/ })
  await expect(viewButton).toHaveCount(1)
  const listHeight = await history.evaluate(element => Math.round(element.getBoundingClientRect().height))
  await history.screenshot({ path: testInfo.outputPath('mobile-recommendation-list.png'), animations: 'disabled' })
  await history.getByRole('button', { name: '카드로 보기' }).click()
  await expect(history.getByRole('status')).toHaveText('1/2')
  await expect(viewButton).toHaveCount(1)
  expect(await history.evaluate(element => Math.round(element.getBoundingClientRect().height))).toBe(listHeight)
  const first = await history.getByRole('button', { name: /추천 설명 열기/ }).getAttribute('aria-label')
  await page.screenshot({ path: testInfo.outputPath('mobile-recommendation-stack.png'), animations: 'disabled' })
  await history.getByRole('button', { name: '다음 카드' }).click()
  await expect(history.getByRole('status')).toHaveText('2/2')
  await expect(history.getByRole('button', { name: /추천 설명 열기/ })).not.toHaveAttribute('aria-label', first!)
  await history.getByRole('button', { name: '목록 보기' }).click()
  await expect(history.getByRole('button', { name: /날씨 추천 [12] 추천 설명 열기/ })).toHaveCount(2)
  expect(exclusions).toHaveLength(3)
})

test('오늘 날씨로 바로 추천하면 자동 색감과 개인 체감 근거를 적용한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const initialTime = new Date('2026-11-06T03:00:00Z')
  await page.clock.install({ time: initialTime })
  await page.addInitScript(() => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: 'granted' }, capabilities: [] }),
      getCurrentLocation: async () => ({ status: 'available', latitude: 37.57, longitude: 126.98, accuracy: 100 }),
    } as unknown as NonNullable<Window['ClosetNative']>
  })
  const contexts: unknown[] = []
  const requests: Array<Record<string, any>> = []
  const thermalContext = { revision: 'cold-feedback-1', direction: 'warmer', strength: 0.4, sampleCount: 3 }
  let refreshWeather = false
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      await route.fulfill({ json: { data: { weatherForecast: {
        date: variables.input.date, temperatureC: refreshWeather ? 22 : 21, meanTemperatureC: refreshWeather ? 19 : 18,
        minTemperatureC: 14, maxTemperatureC: 23, apparentTemperatureC: 20,
        weatherCode: refreshWeather ? 61 : 0, precipitationProbability: refreshWeather ? 80 : 0, recommendedSeason: 'spring', summary: refreshWeather ? '비' : '맑음', source: 'open-meteo',
        expiresAt: new Date(initialTime.getTime() + (refreshWeather ? 1_200_000 : 600_000)).toISOString(),
        attribution: 'Open-Meteo', attributionUrl: 'https://open-meteo.com/',
      } } } })
    } else if (query.includes('query ThermalRecommendationContext')) {
      contexts.push(variables)
      await route.fulfill({ json: { data: { thermalRecommendationContext: thermalContext } } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      requests.push(variables.input)
      expect(variables.input.weather.meanTemperatureC).toBe(18)
      expect(variables.input.thermalContextRevision).toBe(thermalContext.revision)
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: variables.input.date, season: 'spring', ready: true, headline: '체감을 반영한 코디', summary: '보온성을 더 고려했어요.',
        style: null, colorSchemeApplied: true, items: mockApi.wardrobeItems,
        reasons: ['비슷한 평균 기온에서 남긴 체감 기록을 참고해 보온성을 더 고려했어요.'], profileSummary: [], source: 'fallback', model: null,
        thermalContext, weather: variables.input.weather,
      } } } })
    } else await route.fallback()
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await expect(sheet.getByRole('button', { name: '오늘 날씨로 바로 추천', exact: true })).toBeEnabled()
  await expect(sheet.getByRole('button', { name: '계절 선택', exact: true })).toBeInViewport()
  expect(requests).toHaveLength(0)
  await page.screenshot({ path: testInfo.outputPath('weather-recommendation-intro.png'), animations: 'disabled' })
  await sheet.getByRole('button', { name: '오늘 날씨로 바로 추천', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByText('체감을 반영한 코디', { exact: true })).toBeVisible()
  refreshWeather = true
  await page.clock.fastForward(601_000)
  await page.evaluate(() => window.dispatchEvent(new Event('closet:native-app-active')))
  await expect(page.getByRole('button', { name: /오늘 22도/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /오늘 22도/ }).locator('[data-weather-icon=rain] svg')).toBeVisible()
  await expect(sheet.getByText('체감을 반영한 코디', { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: '설명 전체 보기', exact: true }).click()
  const explanation = page.getByRole('dialog', { name: '이 조합을 추천한 이유' })
  await expect(explanation.getByText('비슷한 평균 기온에서 남긴 체감 기록을 참고해 보온성을 더 고려했어요.', { exact: true })).toBeVisible()
  await expect(explanation.getByRole('heading', { name: '조합 포인트' })).toHaveCount(0)
  expect(contexts.length).toBeGreaterThan(0)
  expect((contexts[0] as { meanTemperatureC: number }).meanTemperatureC).toBe(18)
  expect(requests).toHaveLength(1)
  expect(requests[0].colorScheme).toBe('auto')
  expect(requests[0].season).toBe('spring')
})

test('체감 근거가 중간에 바뀌면 최신 근거를 다시 읽고 이전 추천을 표시하지 않는다', async ({ page, mockApi }) => {
  await page.addInitScript(() => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: 'granted' }, capabilities: [] }),
      getCurrentLocation: async () => ({ status: 'available', latitude: 37.57, longitude: 126.98, accuracy: 100 }),
    } as unknown as NonNullable<Window['ClosetNative']>
  })
  let revision = 'old-context'
  // 두 승인 창의 이름이 같아 첫 창이 닫힌 것을 확인한 뒤에만 재승인을 유도한다.
  let releaseChange!: () => void
  const firstConfirmed = new Promise<void>(resolve => { releaseChange = resolve })
  const requestedRevisions: string[] = []
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      await route.fulfill({ json: { data: { weatherForecast: {
        date: variables.input.date, temperatureC: 21, meanTemperatureC: 18, minTemperatureC: 14, maxTemperatureC: 23, apparentTemperatureC: 20,
        weatherCode: 0, precipitationProbability: 0, recommendedSeason: 'spring', summary: '맑음', source: 'open-meteo',
        expiresAt: new Date(Date.now() + 600_000).toISOString(), attribution: 'Open-Meteo', attributionUrl: 'https://open-meteo.com/',
      } } } })
    } else if (query.includes('query ThermalRecommendationContext')) {
      await route.fulfill({ json: { data: { thermalRecommendationContext: { revision, direction: 'cooler', strength: 0.4, sampleCount: 3 } } } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      requestedRevisions.push(variables.input.thermalContextRevision)
      if (variables.input.thermalContextRevision === 'old-context') {
        await firstConfirmed
        revision = 'fresh-context'
        await route.fulfill({ json: { errors: [{ message: '체감 기록이 바뀌었습니다.', extensions: { code: 'THERMAL_CONTEXT_CHANGED' } }] } })
      } else await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: variables.input.date, season: 'spring', ready: true, headline: '최신 체감으로 고른 코디', summary: '가벼운 구성을 더 고려했어요.',
        style: null, colorSchemeApplied: true, items: mockApi.wardrobeItems, reasons: ['체감 기록을 반영했어요.'], profileSummary: [], source: 'fallback', model: null,
        thermalContext: { revision, direction: 'cooler', strength: 0.4, sampleCount: 3 }, weather: variables.input.weather,
      } } } })
    } else await route.fallback()
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await sheet.getByRole('button', { name: '계절 선택', exact: true }).click()
  await sheet.getByRole('button', { name: '현재 날씨로 받기', exact: true }).click()
  try {
    await confirmCredit(page, 'recommendation')
    await expect.poll(() => requestedRevisions).toEqual(['old-context'])
  } finally {
    releaseChange()
  }
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByText('최신 체감으로 고른 코디', { exact: true })).toBeVisible()
  expect(requestedRevisions).toEqual(['old-context', 'fresh-context'])
})

test('위치 권한이 없으면 날씨 없는 추천을 보내지 않고 직접 조건을 고를 수 있다', async ({ page, mockApi }) => {
  await page.addInitScript(() => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: 'denied' }, capabilities: [] }),
      getCurrentLocation: async () => ({ status: 'permission-denied', canAskAgain: false }),
    } as unknown as NonNullable<Window['ClosetNative']>
  })
  const chosenSeasons: string[] = []
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) { await route.fallback(); return }
    const { date, season, colorScheme, weather } = variables.input
    expect(weather).toBeUndefined()
    expect(colorScheme).toBe('auto')
    chosenSeasons.push(season)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date, season, ready: true, combinationCount: 2, headline: '봄 코디', summary: '옷장에 있는 봄옷으로 골랐어요.',
      style: null, colorSchemeApplied: true, items: mockApi.wardrobeItems, reasons: [],
      profileSummary: [], source: 'fallback', model: null, weather: null,
    } } } })
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  await sheet.getByRole('button', { name: '오늘 날씨로 바로 추천', exact: true }).click()
  await expect(sheet.getByRole('alert')).toHaveText('기기 설정에서 위치 권한을 허용해주세요.')
  await expect(sheet.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: '조건 바꾸기', exact: true }).click()
  expect(mockApi.operations).not.toContain('WeatherForecast')
  expect(chosenSeasons).toEqual([])
  await sheet.getByRole('button', { name: '봄', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('heading', { name: '봄 코디' })).toBeVisible()
  expect(chosenSeasons).toEqual(['spring'])
  await expect(sheet.getByRole('button', { name: '자동', exact: true })).toHaveCount(0)
})
