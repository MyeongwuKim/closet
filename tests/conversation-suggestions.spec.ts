import { readFileSync } from 'node:fs'
import { createWardrobeItem, expect, test } from './support/fixture'

const seasons = ['spring', 'summer', 'autumn', 'winter']
const image = 'data:image/png;base64,' + readFileSync('tests/support/mock-shirt.png').toString('base64')

for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) {
  test(`${width}px: 예시는 입력창에만 표시하고 옷 사진으로 요청을 시작해도 승인 전에는 추천하지 않는다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const photos = ['옥스퍼드 셔츠', '포켓 셔츠', '린넨 셔츠', '코튼 셔츠', '체크 셔츠'].map((name, index) =>
      createWardrobeItem({ id: 'shirt' + index, name, seasons, displayImageAsset: { deliveryUrl: image } }))
    mockApi.wardrobeItems = [
      { ...photos[0], id: 'paused', name: '보류한 셔츠', wearAvoidanceReason: 'temporarily_unused', recommendationResumeOn: '2099-01-01' },
      { ...photos[0], id: 'no-photo', name: '사진 없는 옷', displayImageAsset: null },
      ...photos, { ...mockApi.wardrobeItems[1], seasons },
    ]
    await page.goto('/#/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const button = (name: string) => sheet.getByRole('button', { name, exact: true })
    const field = sheet.getByRole('textbox', { name: '코디 요청' })
    await expect(button('옥스퍼드 셔츠 선택')).toBeInViewport({ ratio: 1 })
    await expect(button('다른 옷 보기')).toBeInViewport({ ratio: 1 })
    await expect(button('체크 셔츠 선택')).toHaveCount(0)
    await expect(button('보류한 셔츠 선택')).toHaveCount(0)
    await expect(button('사진 없는 옷 선택')).toHaveCount(0)
    await expect(field).toHaveAttribute('placeholder', '출근룩 만들어 줘')
    await expect(sheet.getByText('이렇게 말해 보세요')).toHaveCount(0)
    await expect(field).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('start.png'), animations: 'disabled' })
    await field.fill('편안한 데이트룩으로 추천해 줘')
    await button('다른 옷 보기').click()
    await expect(field).toHaveValue('편안한 데이트룩으로 추천해 줘')
    await button('체크 셔츠 선택').click()
    await expect(button('추천받기')).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByText('편안한 데이트룩으로 추천해 줘', { exact: true })).toBeVisible()
    await expect(sheet.getByText('체크 셔츠', { exact: true })).toBeVisible()
    await button('취소').click()
    await expect(field).toHaveValue('편안한 데이트룩으로 추천해 줘')
  })

  test(`${width}px: 선택지를 누르면 해당 부위와 설명만 바뀌고 코디별 변경은 무료로 되돌린다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const top = createWardrobeItem({ id: 'knit', name: '그레이 니트', subcategory: '니트', colorName: '그레이', colorHex: '#93908a', seasons })
    const shirt = createWardrobeItem({ id: 'shirt', name: '블루 셔츠', subcategory: '셔츠', colorHex: '#799eb5', seasons })
    const denim = { ...mockApi.wardrobeItems[1], id: 'denim', name: '워시드 데님', subcategory: '데님', colorHex: '#405e74', seasons }
    const coat = createWardrobeItem({ id: 'coat', name: '더플코트', category: 'outer', subcategory: '코트', colorHex: '#292827', seasons })
    const shoes = createWardrobeItem({ id: 'loafers', name: '스웨이드 로퍼', category: 'shoes', subcategory: '로퍼', colorHex: '#876044', seasons })
    const cream = { ...top, name: '크림 니트', id: 'cream', colorHex: '#dbc8a5' }
    const sneakers = { ...shoes, name: '스니커즈', id: 'sneakers', subcategory: '스니커즈', colorHex: '#bfb8ae' }
    const chinos = { ...denim, name: '치노 팬츠', id: 'chinos', subcategory: '치노 팬츠', colorHex: '#9b856b' }
    mockApi.wardrobeItems = [top, shirt, denim, coat, shoes, cream, sneakers, chinos]
    let paid = 0
    let invalidated = false
    const suggestions: {input: Record<string, unknown>; itemIds: string[]}[] = []
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (query.includes('query TodayOutfitRecommendation')) {
        paid++
        const look = { date: variables.input.date, season: variables.input.season, ready: true, headline: '니트와 데님',
          summary: '그레이 니트와 데님으로 차분한 분위기를 내고 브라운 로퍼로 단정함을 더했어요.',
          items: [top, denim, coat, shoes], style: null, reasons: [
            '단색 옷과 함께 입으면 하의에 있는 능직의 사선 결이 더 또렷하게 보여요.',
            '체감온도가 7.3°C라 외출할 땐 더플코트까지 챙겨 입으세요.',
            '짙은 더플코트 안에 밝은 그레이 니트를 입으면 얼굴 쪽으로 시선이 가요.',
          ],
          profileSummary: [], model: 'fixture', source: 'ai', colorSchemeApplied: false }
        return route.fulfill({ json: { data: { todayOutfitRecommendation: { ...look, alternatives: [
          { ...look, items: [shirt, denim, coat, shoes], headline: '셔츠와 데님' },
        ] } } } })
      }
      if (!query.includes('query OutfitChangeSuggestions')) return route.fallback()
      suggestions.push(variables)
      if (invalidated) return route.fulfill({ json: { data: null, errors: [
        { message: '체감 기준이 변경되었습니다.', extensions: { code: 'THERMAL_CONTEXT_CHANGED' } },
      ] } })
      const option = (label: string, targetItemId: string, itemId: string, summary: string) => ({
        label, targetItemId, replacement: { itemId, headline: '니트와 스니커즈', summary,
          reasons: ['로퍼 대신 스니커즈로 바꿨어요.'], brightness: null, warmer: false, colorSchemeApplied: false },
      })
      const items = variables.itemIds as string[]
      const options = items.includes('shirt') ? [] : items.includes('sneakers')
        ? [option('치노 팬츠로', 'denim', 'chinos', '치노 팬츠를 입어요.')]
        : [
          option('이너를 밝게', 'knit', 'cream', '밝은 니트를 입어요.'),
          option('치노 팬츠로', 'denim', 'chinos', '치노 팬츠를 입어요.'),
          option('스니커즈로', 'loafers', 'sneakers', '데님과 스니커즈로 한결 편안한 데이트룩이 됐어요.'),
        ]
      await route.fulfill({ json: { data: { outfitChangeSuggestions: options } } })
    })
    await page.goto('/#/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const button = (name: string) => sheet.getByRole('button', { name, exact: true })
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    await input.fill('데이트룩 좀 만들어주셈')
    await input.press('Enter')
    await expect(button('추천받기')).toBeVisible()
    expect(suggestions).toHaveLength(0)
    await button('추천받기').click()
    const choices = sheet.getByRole('group', { name: '한 벌 바꾸기' })
    await expect(choices.getByRole('button')).toHaveCount(3)
    await expect(choices).toBeInViewport({ ratio: 1 })
    await expect(button('오늘 일정에 담기')).toBeInViewport({ ratio: 1 })
    await expect(button('변경사항 직접 입력')).toHaveCount(0)
    await expect(sheet.getByText(/무료로 바꿀 수 있어요/)).toHaveCount(0)
    await expect(input).toHaveCount(0)
    await expect(button('설명 전체 보기')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('suggestions.png'), animations: 'disabled' })
    await button('설명 전체 보기').click()
    await expect(page.getByRole('heading', { name: '이 조합을 추천한 이유' })).toBeVisible()
    await expect(page.getByText(/능직의 사선 결|체감온도가|챙겨 입으세요/)).toHaveCount(0)
    await expect(page.getByRole('listitem').filter({ hasText: '짙은 더플코트 안에 밝은 그레이 니트' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('points.png'), animations: 'disabled' })
    await page.keyboard.press('Escape')
    await button('스니커즈로').click()
    await expect(button('스니커즈 바꾸기')).toBeFocused()
    await expect(choices.getByRole('button')).toHaveCount(1)
    await expect(sheet.getByText('데님과 스니커즈로 한결 편안한 데이트룩이 됐어요.')).toBeVisible()
    await expect(button('추천받기')).toHaveCount(0)
    expect(suggestions[1].itemIds).toEqual(['knit', 'denim', 'coat', 'sneakers'])
    await page.screenshot({ path: testInfo.outputPath('changed.png'), animations: 'disabled' })
    const comparePositions = async () => Promise.all([
      sheet.getByRole('group', { name: '추천 코디 선택' }), sheet.getByRole('group', { name: '옷별 교체' }),
      button('설명 전체 보기'), button('오늘 일정에 담기'),
    ].map(async locator => (await locator.boundingBox())!.y))
    const positions = await comparePositions()
    await button('코디 2').click()
    await expect(button('블루 셔츠 바꾸기')).toBeVisible()
    await expect(choices).toHaveCount(0)
    await expect.poll(() => suggestions.length).toBe(3)
    expect(await comparePositions()).toEqual(positions)
    await button('코디 1').click()
    await expect(button('스니커즈 바꾸기')).toBeVisible()
    expect(await comparePositions()).toEqual(positions)
    await button('되돌리기').click()
    await expect(button('스웨이드 로퍼 바꾸기')).toBeVisible()
    await expect(choices.getByRole('button')).toHaveCount(3)
    expect(paid).toBe(1)
    expect(suggestions).toHaveLength(3)
    expect(suggestions[0].input.occasion).toBe('date')
    expect(suggestions[0].input).not.toHaveProperty('conversation')
    expect(mockApi.plannerEntries).toHaveLength(0)

    if (width === 390) {
      await button('코디 2').click()
      await expect(button('블루 셔츠 바꾸기')).toBeVisible()
      invalidated = true
      await page.clock.setFixedTime(await page.evaluate(() => Date.now() + 61_000))
      const response = page.waitForResponse(result => result.request().postData()?.includes('query OutfitChangeSuggestions') ?? false)
      await button('코디 1').click()
      await response
      await expect(button('스웨이드 로퍼 바꾸기')).toBeVisible()
      await expect(choices).toHaveCount(0)
      expect(paid).toBe(1)
    }
  })
}
