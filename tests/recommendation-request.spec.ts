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
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      requests.push(variables.input)
      await gate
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
    const trigger = page.getByRole('button', { name: 'AI 코디 추천', exact: true })
    await trigger.click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const height = (await sheet.boundingBox())!.height
    const history = sheet.getByRole('button', { name: '추천 기록 보기' })
    await history.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(sheet.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Tab')
    await expect(history).toBeFocused()
    await history.click()
    const nested = page.getByRole('dialog', { name: '추천 기록', exact: true })
    await expect(nested).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(nested.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(nested).toHaveCount(0)
    await expect(history).toBeFocused()
    await expect(sheet).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await page.screenshot({ path: testInfo.outputPath('start.png'), animations: 'disabled' })
    expect((await sheet.boundingBox())!.height).toBeCloseTo(height, 0)
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    const send = async (text: string) => {
      await input.fill(text)
      await sheet.getByRole('button', { name: '보내기' }).click()
    }
    await send('빨간 아우터')
    await expect(sheet.getByText(/맞는 옷이 없어요/)).toBeVisible()
    await send('검은색아우터 중심으로 코디좀해주셈')
    await sheet.getByRole('button', { name: /블랙 재킷/ }).click()
    await send('검은색아우터 중심으로 코디좀해주셈!')
    await expect(sheet.getByText('검은색아우터 중심으로 코디좀해주셈!', { exact: true })).toBeVisible()
    const picked = sheet.getByRole('button', { name: /블랙 재킷/ })
    await expect(picked).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toHaveLength(0)
    await page.screenshot({ path: testInfo.outputPath('request.png'), animations: 'disabled' })
    const message = sheet.getByText('검은색아우터 중심으로 코디좀해주셈!', { exact: true })
    const messageY = (await message.boundingBox())!.y
    const inputY = (await input.boundingBox())!.y
    await sheet.getByRole('button', { name: '추천받기', exact: true }).click()
    try {
      await expect(message).toBeInViewport({ timeout: 2000 })
      await expect(sheet.getByRole('status').filter({ hasText: '코디를 고르고 있어요' })).toBeVisible()
      await expect(input).toBeDisabled()
      expect((await message.boundingBox())!.y).toBeCloseTo(messageY, 0)
      expect((await input.boundingBox())!.y).toBeCloseTo(inputY, 0)
      expect.soft((await sheet.boundingBox())!.height).toBeCloseTo(height, 0)
      await page.screenshot({ path: testInfo.outputPath('loading.png'), animations: 'disabled' })
    } finally {
      release()
    }
    await sheet.getByRole('button', { name: '코디 2', exact: true }).click()
    await expect(sheet.getByText('니트와 재킷', { exact: true })).toBeVisible()
    await expect(input).toHaveCount(0)
    expect((await message.boundingBox())!.y).toBeCloseTo(messageY, 0)
    await expect(sheet.getByRole('button', { name: '이 코디에 요청 추가' })).toBeInViewport({ ratio: 1 })
    expect.soft((await sheet.boundingBox())!.height).toBeCloseTo(height, 0)
    await expect.soft(sheet.getByRole('button', { name: '설명 전체 보기' })).toBeInViewport({ ratio: 1, timeout: 1000 })
    await page.screenshot({ path: testInfo.outputPath('choices.png'), animations: 'disabled' })
    await page.setViewportSize(viewport.width === 390 ? { width: 320, height: 568 } : { width: 844, height: 390 })
    await expect(sheet.getByRole('button', { name: '코디 2', exact: true })).toBeInViewport({ ratio: 1 })
    if (viewport.width === 1440) {
      await expect(sheet.locator('header').getByText('AI 코디 추천', { exact: true })).toBeInViewport()
      expect((await sheet.locator('header').boundingBox())!.height).toBeLessThanOrEqual(50)
    }
    const preview = sheet.getByRole('button', { name: '추천 코디 구성 변경하기' })
    await preview.scrollIntoViewIfNeeded()
    await expect(preview).toBeInViewport({ ratio: 0.95 })
    await page.screenshot({ path: testInfo.outputPath('compact.png'), animations: 'disabled' })
    const apply = sheet.getByRole('button', { name: '오늘 일정에 담기' })
    await apply.scrollIntoViewIfNeeded()
    await expect(apply).toBeInViewport({ ratio: 1 })
    const choiceCount = sheet.getByText('추천 코디 2개')
    await choiceCount.scrollIntoViewIfNeeded()
    await expect(choiceCount).toBeInViewport({ ratio: 1 })
    expect(await choiceCount.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('actions.png'), animations: 'disabled' })
    await page.setViewportSize(viewport)
    await preview.click()
    await page.getByRole('dialog', { name: '오늘의 추천 코디 상세' }).getByRole('button', { name: /봄 니트.*아이템 바꾸기/ }).click()
    await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
    const picker = page.getByRole('dialog', { name: '상의 옷 선택' })
    await expect(picker.getByRole('button', { name: '옷장 닫기' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(picker.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Shift+Tab')
    await expect(picker.getByRole('button', { name: '옷장 닫기' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(picker.getByRole('button').last()).toBeFocused()
    await picker.getByRole('button', { name: /테스트 셔츠/ }).click()
    await expect(picker).toHaveCount(0)
    const detail = page.getByRole('dialog', { name: '오늘의 추천 코디 상세' })
    await expect(detail.getByRole('button', { name: /테스트 셔츠.*아이템 바꾸기/ })).toBeVisible()
    await expect(detail.getByRole('button', { name: /블랙 재킷.*아이템 바꾸기/ })).toBeVisible()
    await detail.getByRole('button', { name: '추천 코디로 돌아가기' }).click()
    await preview.click()
    await expect(page.getByRole('dialog', { name: '오늘의 추천 코디 상세' }).getByRole('group', { name: /봄 니트, 테스트 바지, 블랙 재킷/ })).toBeVisible()
    await page.getByRole('button', { name: '추천 코디로 돌아가기' }).click()
    await sheet.getByRole('button', { name: '뒤로가기', exact: true }).click()
    await expect(input).toHaveValue('검은색아우터 중심으로 코디좀해주셈!')
    expect(requests).toEqual([expect.objectContaining({ baseItemId: 'jacket', includeAlternatives: true })])
    // 사용권 확인 전에 다시 적은 문장은 전송하지 않고 최종 요청만 전달한다.
    expect(requests).toEqual([expect.objectContaining({ conversation: ['검은색아우터 중심으로 코디좀해주셈!'] })])
    expect(JSON.stringify(requests)).not.toContain('빨간 아우터')
    expect(errors).toEqual([])
  })
}
