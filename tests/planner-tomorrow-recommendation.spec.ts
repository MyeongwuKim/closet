import { confirmCredit } from './support/creditConfirmation'
import type { Page } from '@playwright/test'
import type { WeatherSnapshot } from '../packages/types/src/index'
import { createOutfit, createWardrobeItem, expect, test, type MockApi } from './support/fixture'

// 기기에서는 토요일이지만 한국은 일요일인 시각이다. 내일은 다음 주 월요일이다.
test.use({ timezoneId: 'America/Los_Angeles' })
const now = new Date('2026-11-07T15:30:00Z')
const today = '2026-11-08'
const tomorrow = '2026-11-09'
const recommendedName = '비 오는 날의 코디'
const thermalContext = { revision: 'tomorrow-weather-test', direction: 'warmer', strength: 0.4, sampleCount: 3 }

function forecast(date: string): WeatherSnapshot {
  const isTomorrow = date === tomorrow
  const isThirdDay = date === '2026-11-11'
  return {
    date,
    expiresAt: new Date(now.getTime() + 600_000).toISOString(),
    temperatureC: isThirdDay ? 7.5 : isTomorrow ? 13 : date === today ? 24 : 20,
    meanTemperatureC: isThirdDay ? 7.5 : isTomorrow ? 13 : 20,
    minTemperatureC: isThirdDay ? 4 : isTomorrow ? 9 : 16,
    maxTemperatureC: isThirdDay ? 11 : isTomorrow ? 17 : 26,
    apparentTemperatureC: isTomorrow ? 12 : 23,
    precipitationProbability: isTomorrow ? 80 : 0,
    weatherCode: isTomorrow ? 63 : 0,
    summary: isTomorrow ? '비' : '맑음',
    recommendedSeason: 'autumn',
    source: 'open-meteo',
    attribution: 'Open-Meteo',
    attributionUrl: 'https://open-meteo.com/',
  }
}

/** 모의 기기 위치와 날짜별 예보를 제공하고 추천·일정 저장 요청에 전달된 날짜와 근거를 기록한다. */
async function mockTomorrowWeather(page: Page, mockApi: MockApi, locationGranted = true) {
  await page.clock.setFixedTime(now)
  await page.addInitScript((granted) => {
    window.ClosetRuntimeConfig = { isNativeWebView: true }
    window.ClosetNative = {
      getAppInfo: async () => ({ permissions: { location: granted ? 'granted' : 'denied' }, capabilities: [] }),
      getCurrentLocation: async () => granted
        ? { status: 'available', latitude: 37.57, longitude: 126.98, accuracy: 100 }
        : { status: 'permission-denied', canAskAgain: false },
    } as unknown as NonNullable<Window['ClosetNative']>
  }, locationGranted)
  mockApi.wardrobeItems.push(createWardrobeItem({ id: 'rain-jacket', name: '비 오는 날 재킷', category: 'outer', seasons: ['autumn'] }))
  const weatherDates: string[] = []
  const recommendationInputs: unknown[] = []
  const replacementInputs: unknown[] = []
  const thermalInputs: unknown[] = []
  const plannerInputs: unknown[] = []

  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast')) {
      const date = variables.input.date as string
      weatherDates.push(date)
      await route.fulfill({ json: { data: { weatherForecast: forecast(date) } } })
    } else if (query.includes('query ThermalRecommendationContext')) {
      thermalInputs.push(variables)
      await route.fulfill({ json: { data: { thermalRecommendationContext: thermalContext } } })
    } else if (query.includes('query OutfitReplacements')) {
      replacementInputs.push(variables.input)
      await route.fulfill({ json: { data: { outfitReplacements: [] } } })
    } else if (query.includes('query TodayOutfitRecommendation')) {
      const { date, season, colorScheme, weather } = variables.input
      recommendationInputs.push(variables.input)
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date, season, colorScheme, colorSchemeApplied: true, ready: true, combinationCount: 1,
        headline: recommendedName, summary: '비 예보와 일교차를 고려했어요.',
        items: mockApi.wardrobeItems, reasons: [], profileSummary: [], style: null,
        source: 'fallback', model: null, thermalContext: weather ? thermalContext : null, weather,
      } } } })
    } else {
      if (query.includes('mutation SetDirectPlannerEntry')) plannerInputs.push(variables.input)
      await route.fallback()
    }
  })

  return { weatherDates, recommendationInputs, thermalInputs, plannerInputs, replacementInputs }
}

test('한국 기준 내일의 예보로 다음 주 일정에 코디를 담고 오늘의 착용 기록은 유지한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const requests = await mockTomorrowWeather(page, mockApi)
  const wornOutfit = createOutfit({ name: '오늘 이미 입은 코디' })
  const wornEntry = {
    date: today, title: wornOutfit.name, occasion: null, temperatureC: 24, weatherSummary: '맑음',
    outfit: { ...wornOutfit, plannerOnly: true },
    wornAt: '2026-11-07T15:15:00Z', wearFeeling: 'comfortable' as const, wearTemperatureC: 20,
  }
  mockApi.plannerEntries = [wornEntry]
  const savedToday = structuredClone(wornEntry)

  await page.goto('/#/plan')
  await expect(page.getByRole('heading', { name: '오늘', exact: true })).toHaveText('오늘')
  await expect(page.getByText(wornOutfit.name, { exact: true })).toBeVisible()
  await expect(page.getByText('착용 완료', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /오늘 24도, 맑음/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'AI 코디 변경', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '다음 날짜', exact: true }).click()

  await expect(page.getByRole('heading', { name: '2026년 11월 9일 월요일' })).toHaveText('11.09')
  const tomorrowForecast = page.getByRole('dialog', { name: '기온별 착용 코디', exact: true })
  const forecastToggle = page.getByRole('button', { name: '기온별 착용 코디 보기', exact: true })
  await expect(forecastToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(tomorrowForecast).toHaveCount(0)
  await forecastToggle.click()
  await expect(tomorrowForecast.getByText('예보 평균 13℃ 기준', { exact: true })).toBeVisible()
  await tomorrowForecast.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  await expect(page.getByRole('button', { name: /오늘 24도, 맑음/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /내일 예보 13도, 비/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /내일 예보 13도, 비/ }).getByText('9°–17°')).toBeVisible()
  await expect(page.getByRole('button', { name: '내일 코디 추천', exact: true })).toBeInViewport()
  expect(requests.weatherDates).toEqual([today, tomorrow])
  expect(requests.recommendationInputs).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('tomorrow-forecast-mobile.png'), animations: 'disabled' })

  await page.getByRole('button', { name: '내일 코디 추천', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  const sheet = page.getByRole('dialog', { name: '내일의 AI 코디 추천', exact: true })
  await expect(sheet.getByRole('heading', { name: recommendedName })).toBeVisible()
  const addToTomorrow = sheet.getByRole('button', { name: '내일 일정에 담기', exact: true })
  await expect(addToTomorrow).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('tomorrow-recommendation-mobile.png'), animations: 'disabled' })
  expect(requests.recommendationInputs).toEqual([expect.objectContaining({
    date: tomorrow,
    season: 'autumn',
    colorScheme: 'auto',
    weather: expect.objectContaining({ date: tomorrow, meanTemperatureC: 13, precipitationProbability: 80 }),
    thermalContextRevision: thermalContext.revision,
  })])
  expect(requests.thermalInputs).toContainEqual({ date: tomorrow, meanTemperatureC: 13 })

  let releaseDayRefetch = () => {}
  const dayRefetchReady = new Promise<void>((resolve) => { releaseDayRefetch = resolve })
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (requests.plannerInputs.length > 0 && query.includes('query PlannerEntries') && variables.from === tomorrow && variables.to === tomorrow) {
      await dayRefetchReady
    }
    await route.fallback()
  })
  const tomorrowCard = page.getByRole('link', { name: /11월 9일 월요일, 비 오는 날의 코디, 옷 설정하기/ })
  try {
    await addToTomorrow.click()
    const offer = page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' })
    await offer.getByRole('button', { name: '나중에' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(tomorrowCard).toBeVisible()
  } finally {
    releaseDayRefetch()
  }
  expect(requests.plannerInputs).toEqual([expect.objectContaining({
    date: tomorrow, weekStartsOn: tomorrow, temperatureC: 13, weatherSummary: '비',
    itemIds: mockApi.wardrobeItems.map((item) => item.id),
  })])
  expect(requests.recommendationInputs).toHaveLength(1)
  expect(mockApi.plannerEntries.find((entry) => entry.date === today)).toEqual(savedToday)
  expect(mockApi.plannerEntries.find((entry) => entry.date === tomorrow)).toMatchObject({
    wornAt: null,
    temperatureC: 13,
    weatherSummary: '비',
  })
  await page.reload()
  await expect(tomorrowCard).toBeVisible()
  await expect(page.getByRole('group', { name: '실제 착용 확인' })).toHaveCount(0)
  await expect(forecastToggle).toHaveAttribute('aria-expanded', 'false')
  await tomorrowCard.click()
  await expect(page.getByRole('heading', { name: recommendedName, exact: true })).toBeVisible()
  await expect(tomorrowForecast).toHaveCount(0)
  await page.getByRole('button', { name: '플래너로 돌아가기', exact: true }).click()
  await expect(forecastToggle).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: '이전 날짜', exact: true }).click()
  await expect(page.getByRole('heading', { name: '오늘', exact: true })).toHaveText('오늘')
  await expect(page.getByText(wornOutfit.name, { exact: true })).toBeVisible()
  await expect(page.getByText('착용 완료', { exact: true })).toBeVisible()
})

test('모바일에서 모레 이후 날짜는 선택한 날의 계절로 추천받는다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const requests = await mockTomorrowWeather(page, mockApi, false)
  await page.goto('/#/plan?view=today&date=2026-11-11')
  await page.getByRole('button', { name: '11월 11일 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '11월 11일의 AI 코디 추천', exact: true })
  await expect(sheet.getByRole('button', { name: /날씨|예보/ })).toHaveCount(0)
  await sheet.getByRole('button', { name: '가을', exact: true }).click()
  expect(requests.recommendationInputs).toEqual([])
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('button', { name: '11월 11일 일정에 담기' })).toBeVisible()
  expect(requests.recommendationInputs).toEqual([expect.objectContaining({ date: '2026-11-11', season: 'autumn' })])
  expect(requests.recommendationInputs[0]).not.toHaveProperty('weather')
})

test('좁은 플래너에서 선택한 날짜의 예보로 추천해도 오늘 날씨를 쓰지 않는다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const requests = await mockTomorrowWeather(page, mockApi)
  await page.goto('/#/plan?view=today&date=2026-11-11')
  const forecast = page.getByRole('button', { name: /이날 예보 7.5도/ })
  await expect(forecast.getByText('4°–11°')).toBeVisible()
  expect((await forecast.boundingBox())!.height).toBeLessThanOrEqual(48)
  await page.screenshot({ path: testInfo.outputPath('selected-forecast.png'), animations: 'disabled' })
  await page.getByRole('button', { name: '11월 11일 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '11월 11일의 AI 코디 추천', exact: true })
  await sheet.getByRole('button', { name: '이날 예보로 받기' }).click()
  expect(requests.recommendationInputs).toEqual([])
  await confirmCredit(page, 'recommendation')
  await expect(sheet.getByRole('button', { name: '11월 11일 일정에 담기' })).toBeVisible()
  expect(requests.recommendationInputs).toEqual([expect.objectContaining({
    date: '2026-11-11', weather: expect.objectContaining({ date: '2026-11-11' }),
  })])
  expect(requests.weatherDates).toEqual(['2026-11-11'])
})

test('데스크톱 날짜 상세에는 예보 없이 코디를 보여주고 하루 보기에서 내일 코디를 바꾼다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const requests = await mockTomorrowWeather(page, mockApi)
  const previousOutfit = createOutfit({ name: '미리 담은 월요일 코디' })
  mockApi.outfits.push(createOutfit({ id: 'existing-rain-outfit', items: mockApi.wardrobeItems.map((item, layerOrder) => ({ wardrobeItemId: item.id, layerOrder })) }))
  mockApi.plannerEntries = [{
    date: tomorrow, title: previousOutfit.name, occasion: null, temperatureC: null, weatherSummary: null,
    outfit: { ...previousOutfit, plannerOnly: true }, wornAt: null,
  }]

  await page.goto('/#/plan?view=month&month=2026-11')
  await page.getByRole('link', { name: `${tomorrow}, ${previousOutfit.name}`, exact: true }).click()
  const tomorrowForecast = page.getByRole('dialog', { name: '기온별 착용 코디', exact: true })
  await expect(page.getByRole('heading', { name: previousOutfit.name, exact: true })).toBeVisible()
  await expect(tomorrowForecast).toHaveCount(0)
  await expect(page.getByRole('button', { name: '내일 코디 추천', exact: true })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('tomorrow-detail-desktop.png'), animations: 'disabled' })
  await page.getByRole('button', { name: '플래너로 돌아가기', exact: true }).click()
  await expect(page.getByRole('link', { name: `${tomorrow}, ${previousOutfit.name}`, exact: true })).toBeVisible()

  await page.goto(`/#/plan?view=today&date=${tomorrow}`)
  await page.getByRole('button', { name: '기온별 착용 코디 보기', exact: true }).click()
  await expect(tomorrowForecast.getByText('예보 평균 13℃ 기준', { exact: true })).toBeVisible()
  await tomorrowForecast.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  expect(requests.recommendationInputs).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('tomorrow-forecast-desktop.png'), animations: 'disabled' })

  await page.getByRole('button', { name: '내일 코디 추천', exact: true }).click()
  await confirmCredit(page, 'recommendation')
  const sheet = page.getByRole('dialog', { name: '내일의 AI 코디 추천', exact: true })
  await sheet.getByRole('button', { name: '추천 코디 구성 변경하기' }).click()
  const recommendationDetail = page.getByRole('dialog', { name: '내일의 추천 코디 상세', exact: true })
  await recommendationDetail.getByRole('button', { name: '내일 코디 바꾸기', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' })).toHaveCount(0)
  await expect.poll(() => mockApi.plannerEntries.find((entry) => entry.date === tomorrow)?.title).toBe(recommendedName)
  expect(requests.plannerInputs).toEqual([expect.objectContaining({ date: tomorrow, weekStartsOn: tomorrow })])

  await page.reload()
  await expect(page.getByRole('link', { name: /비 오는 날의 코디, 옷 설정하기/ })).toBeVisible()
  await expect(tomorrowForecast).toHaveCount(0)
})

test('내일 예보를 위한 위치 권한이 없으면 날씨 없는 추천을 자동으로 보내지 않는다', async ({ page, mockApi }) => {
  const requests = await mockTomorrowWeather(page, mockApi, false)
  await page.goto(`/#/plan?view=today&date=${tomorrow}`)
  await page.getByRole('button', { name: '내일 코디 추천', exact: true }).click()

  const sheet = page.getByRole('dialog', { name: '내일의 AI 코디 추천', exact: true })
  await expect(sheet.getByRole('alert')).toHaveText('기기 설정에서 위치 권한을 허용해주세요.')
  await expect(sheet.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible()
  await expect(sheet.getByRole('button', { name: '조건 바꾸기', exact: true })).toBeVisible()
  expect(requests.weatherDates).toEqual([])
  expect(requests.recommendationInputs).toEqual([])
  expect(requests.plannerInputs).toEqual([])
})

test('기온별 착용 코디는 모든 일간 날짜에서 바로 열리고 선택일 기준으로 조회한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const requests = await mockTomorrowWeather(page, mockApi)
  const outfit = createOutfit({ name: '미리 고른 코디' })
  mockApi.plannerEntries = [
    { date: '2026-11-07', title: outfit.name, wornAt: '2026-11-07T03:00:00Z', wearTemperatureC: 9, manualWearTemperatureC: 11, occasion: null, weatherSummary: null, temperatureC: null, outfit: { ...outfit, plannerOnly: true } },
    ...[tomorrow, '2026-11-10'].map((date) => ({ date, title: outfit.name, occasion: null, weatherSummary: null, temperatureC: null, outfit: { ...outfit, plannerOnly: true } })),
  ]
  const historyInputs: Array<Record<string, unknown>> = []
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query TemperatureWearHistory')) historyInputs.push(variables.input)
    await route.fallback()
  })
  await page.goto('/#/plan?view=today')
  const trigger = page.getByRole('button', { name: '기온별 착용 코디 보기', exact: true })
  const popup = page.getByRole('dialog', { name: '기온별 착용 코디', exact: true })
  await expect(trigger).toBeVisible()
  await trigger.click()
  await expect(popup.getByText('예보 평균 20℃ 기준', { exact: true })).toBeVisible()
  await popup.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  await expect(trigger).toBeFocused()
  await page.getByRole('button', { name: '이전 날짜', exact: true }).click()
  await expect(trigger).toContainText('착용 기록 평균 11℃와 비슷한 날의 코디')
  await trigger.click()
  await expect(popup.getByText('착용 기록 평균 11℃ 기준', { exact: true })).toBeVisible()
  await expect.poll(() => historyInputs.at(-1)).toMatchObject({ minTemperatureC: 8, maxTemperatureC: 14 })
  await popup.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  await page.getByRole('button', { name: '다음 날짜', exact: true }).click()
  await page.getByRole('button', { name: '다음 날짜', exact: true }).click()

  const card = page.locator('.plan-today-card')
  await expect(trigger).toBeVisible()
  const buttonBounds = (await trigger.boundingBox())!
  const stageBounds = (await card.getByRole('region', { name: '날짜별 착장 갤러리' }).boundingBox())!
  expect(stageBounds.y + stageBounds.height).toBeLessThanOrEqual(buttonBounds.y)
  const cardBounds = await card.boundingBox()
  await trigger.click()
  await expect(popup.getByText('예보 평균 13℃ 기준', { exact: true })).toBeVisible()
  await expect.poll(() => historyInputs.at(-1)).toMatchObject({ minTemperatureC: 10, maxTemperatureC: 16 })
  expect(await card.boundingBox()).toEqual(cardBounds)
  await expect(page).toHaveURL(new RegExp('date=' + tomorrow))
  await page.screenshot({ path: testInfo.outputPath('tomorrow-wear-history.png'), animations: 'disabled' })
  await popup.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  await expect(trigger).toBeFocused()
  await page.getByRole('button', { name: '다음 날짜', exact: true }).click()
  await expect(trigger).toBeVisible()
  await trigger.click()
  await expect(popup.getByText('예보 평균 20℃ 기준', { exact: true })).toBeVisible()
  expect(historyInputs).toContainEqual(expect.objectContaining({ minTemperatureC: 17, maxTemperatureC: 23 }))
  await popup.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  // 세 번째 미래 날짜의 예보 응답을 지연시켜도 이전 날짜 기온으로 조회하면 안 된다.
  let releaseThirdForecast!: () => void
  const thirdForecastGate = new Promise<void>((resolve) => { releaseThirdForecast = resolve })
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    if (query.includes('query WeatherForecast') && variables.input.date === '2026-11-11') await thirdForecastGate
    await route.fallback()
  })
  try {
    const countBefore = historyInputs.length
    const track = (await page.locator('.plan-gallery-track').boundingBox())!
    await page.mouse.move(track.x + track.width * .7, track.y + track.height * .5)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width * .3, track.y + track.height * .5, { steps: 8 })
    await page.mouse.up()
    await expect(page).toHaveURL(/date=2026-11-11$/)
    await expect(trigger).toContainText('선택한 날짜의 기온 확인 중')
    await trigger.click()
    await expect(popup.getByText('11월 11일 (수)', { exact: true })).toBeVisible()
    await expect(popup.getByText('기온 확인 중', { exact: true })).toBeVisible()
    expect(historyInputs).toHaveLength(countBefore)
    releaseThirdForecast()
    await expect(popup.getByText('예보 평균 7.5℃ 기준', { exact: true })).toBeVisible()
    await expect.poll(() => historyInputs.at(-1)).toMatchObject({ minTemperatureC: 4.5, maxTemperatureC: 10.5 })
    expect(requests.weatherDates).toContain('2026-11-11')
    await popup.getByRole('button', { name: '착용 코디 목록 닫기' }).click()
  } finally {
    releaseThirdForecast()
  }
  expect(requests.recommendationInputs).toEqual([])
})

test('오늘 대화에서 내일 기온은 무료로 보고 내일 출근룩은 확인한 뒤 다음 주에만 저장한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const requests = await mockTomorrowWeather(page, mockApi)
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const input = sheet.getByRole('textbox', { name: '코디 요청' })
  await input.fill('내일 입기엔 추울까?')
  await input.press('Enter')
  await expect(sheet.getByText(tomorrow + ' 예보')).toBeVisible()
  await expect(sheet.getByText(/체감 12/)).toBeVisible()
  expect(requests.recommendationInputs).toHaveLength(0)
  await input.fill('내일 출근룩 추천해 줘')
  await input.press('Enter')
  await expect(sheet.getByRole('heading', { name: /내일 · 출근룩/ })).toBeVisible()
  expect(requests.recommendationInputs).toHaveLength(0)
  await sheet.getByRole('button', { name: '추천받기', exact: true }).click()
  await sheet.getByRole('button', { name: mockApi.wardrobeItems[0].name + ' 바꾸기' }).click()
  await expect(page.getByText(/지금 조건에 맞는 다른 옷이 없어요/)).toBeVisible()
  expect(requests.replacementInputs).toEqual([expect.objectContaining({
    date: tomorrow, occasion: 'work', weather: expect.objectContaining({ date: tomorrow, apparentTemperatureC: 12 }),
    thermalContextRevision: thermalContext.revision,
  })])
  await page.getByRole('button', { name: '교체 취소' }).click()
  await sheet.getByRole('button', { name: '내일 일정에 담기' }).click()
  await page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' }).getByRole('button', { name: '나중에' }).click()
  await expect(sheet).toHaveCount(0)
  expect(requests.recommendationInputs).toEqual([expect.objectContaining({
    date: tomorrow, occasion: 'work', weather: expect.objectContaining({ date: tomorrow }),
  })])
  expect(requests.plannerInputs).toEqual([expect.objectContaining({ date: tomorrow, weekStartsOn: tomorrow, temperatureC: 13 })])
})

for (const granted of [true, false]) {
  test(`옷장에서 연 채팅에서 오늘 위치 권한 ${granted ? '허용 시 예보와 체감을' : '거부 시 계절만'} 확인 후 한 번 추천한다`, async ({ page, mockApi }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const requests = await mockTomorrowWeather(page, mockApi, granted)
    await page.goto('/#/closet')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    await input.fill('데이트룩좀 만들어주셈')
    await input.press('Enter')
    const confirm = sheet.getByRole('button', { name: '추천받기', exact: true })
    await expect(confirm).toBeVisible()
    expect(requests.recommendationInputs).toHaveLength(0)
    expect(requests.weatherDates).toEqual(granted ? [today] : [])
    await confirm.click()
    await expect(sheet.getByRole('button', { name: '오늘 일정에 담기' })).toBeVisible()
    expect(requests.recommendationInputs).toEqual([expect.objectContaining({ date: today, occasion: 'date' })])
    if (granted) {
      expect(requests.recommendationInputs[0]).toMatchObject({
        season: 'autumn', weather: { date: today, apparentTemperatureC: 23 }, thermalContextRevision: thermalContext.revision,
      })
    } else {
      expect(requests.recommendationInputs[0]).not.toHaveProperty('weather')
      expect(requests.thermalInputs).toHaveLength(0)
    }
  })
}

test('오늘 예보가 달력과 다르면 전체 검정 아우터에서 다시 고르고 지정한 계절은 유지한다', async ({ page, mockApi }) => {
  const requests = await mockTomorrowWeather(page, mockApi)
  const outer = { category: 'outer', colorName: '블랙', colorHex: '#111111' } as const
  mockApi.wardrobeItems = [
    createWardrobeItem({ ...outer, id: 'autumn-jacket', name: '얇은 재킷', subcategory: '재킷', seasons: ['autumn'] }),
    createWardrobeItem({ ...outer, id: 'winter-coat', name: '울 코트', subcategory: '코트', seasons: ['winter'] }),
  ]
  // 한국 날짜는 11월이지만 예보는 겨울이다.
  await page.route('**/graphql', async route => {
    const { query } = route.request().postDataJSON()
    if (!query.includes('query WeatherForecast')) return route.fallback()
    await route.fulfill({ json: { data: { weatherForecast: {
      ...forecast(today), recommendedSeason: 'winter', apparentTemperatureC: 1, temperatureC: 3,
      minTemperatureC: -1, maxTemperatureC: 6, meanTemperatureC: 2,
    } } } })
  })
  await page.goto('/#/closet')
  for (const message of ['검정 아우터로 데이트룩 만들어줘', '가을 검정 아우터로 데이트룩 만들어줘']) {
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    await input.fill(message)
    await input.press('Enter')
    await sheet.getByRole('button', { name: '추천받기', exact: true }).click()
    await expect(sheet.getByRole('button', { name: '오늘 일정에 담기' })).toBeVisible()
    await sheet.getByRole('button', { name: 'AI 코디 추천 닫기' }).click()
  }
  expect(requests.recommendationInputs).toEqual([
    expect.objectContaining({ season: 'winter', requiredItemIds: ['winter-coat'], weather: expect.objectContaining({ apparentTemperatureC: 1 }) }),
    expect.objectContaining({ season: 'autumn', requiredItemIds: ['autumn-jacket'] }),
  ])
  expect(requests.recommendationInputs[1]).not.toHaveProperty('weather')
})
