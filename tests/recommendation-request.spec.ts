import { createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 문장으로 기준 옷을 찾아 한 번의 추천에서 코디를 바꿔 고른다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const [shirt, pants] = mockApi.wardrobeItems
    const coat = createWardrobeItem({ id: 'coat', name: '검정 코트', colorName: '블랙', category: 'outer', subcategory: '코트' })
    const jacket = { ...coat, id: 'jacket', name: '블랙 재킷', subcategory: '재킷' }
    const knit = createWardrobeItem({ id: 'knit', name: '봄 니트', subcategory: '니트' })
    mockApi.wardrobeItems.push(coat, jacket, knit)
    const requests: unknown[] = []
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      requests.push(variables.input)
      const primary = {
        date: variables.input.date, season: 'spring', ready: true, combinationCount: 2,
        headline: '셔츠와 재킷', summary: '셔츠 위에 재킷을 걸쳐요.', items: [shirt, pants, jacket],
        style: null, reasons: [], profileSummary: [], model: 'fixture', source: 'ai', colorSchemeApplied: false,
      }
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        ...primary, alternatives: [{ ...primary, source: 'fallback', items: [knit, pants, jacket], headline: '니트와 재킷', summary: '니트 위에 재킷을 걸쳐요.' }],
      } } } })
    })
    await page.goto('/#/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    await sheet.getByText('원하는 옷을 말해보세요').click()
    const input = sheet.getByRole('searchbox')
    await input.fill('빨간 아우터')
    await expect(sheet.getByText(/맞는 옷이 없어요/)).toBeVisible()
    await input.fill('검은색아우터 중심으로 코디좀해주셈')
    await sheet.getByText('블랙 재킷').click()
    expect(requests).toHaveLength(0)
    await page.screenshot({ path: testInfo.outputPath('request.png'), animations: 'disabled' })
    await sheet.getByText('이 옷으로 최대 3가지 코디 추천').click()
    await sheet.getByRole('button', { name: '코디 2', exact: true }).click()
    await expect(sheet.getByText('니트와 재킷', { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('choices.png'), animations: 'disabled' })
    await sheet.getByRole('button', { name: '추천 코디 구성 변경하기' }).click()
    await expect(page.getByRole('dialog', { name: '오늘의 추천 코디 상세' }).getByRole('group', { name: /봄 니트, 테스트 바지, 블랙 재킷/ })).toBeVisible()
    expect(requests).toEqual([expect.objectContaining({ baseItemId: 'jacket', includeAlternatives: true })])
    expect(JSON.stringify(requests)).not.toContain('검은색')
    expect(errors).toEqual([])
  })
}
