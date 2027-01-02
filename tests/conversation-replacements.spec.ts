import { createWardrobeItem, expect, test } from './support/fixture'

for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) {
  test(`${width}px: 두 번째 코디의 이너만 미리 보고 되돌리거나 그대로 일정과 코디북에 저장한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: width === 390 ? 'no-preference' : 'reduce' })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const seasons = ['spring', 'summer', 'autumn', 'winter']
    const shirt = createWardrobeItem({ id: 'shirt', name: '블루 셔츠', colorName: '블루', colorHex: '#7296b2', seasons })
    const knit = { ...shirt, id: 'knit', name: '그레이 니트', subcategory: '니트', colorName: '그레이', colorHex: '#838383' }
    const cream = { ...knit, id: 'cream', name: '크림 니트', colorName: '크림', colorHex: '#efe4c7' }
    const ivory = { ...shirt, id: 'ivory', name: '아이보리 셔츠', colorName: '아이보리', colorHex: '#faf5df' }
    const navy = { ...shirt, id: 'navy', name: '네이비 셔츠', colorName: '네이비', colorHex: '#172233' }
    const pants = { ...mockApi.wardrobeItems[1], name: '차콜 슬랙스', seasons }
    const denim = { ...pants, id: 'denim', name: '인디고 데님', subcategory: '데님', colorHex: '#354969', colorName: '인디고' }
    const coat = createWardrobeItem({ id: 'coat', name: '울 코트', category: 'outer', subcategory: '코트', colorName: '블랙', colorHex: '#272423', seasons })
    const shoes = createWardrobeItem({ id: 'shoes', name: '스니커즈', category: 'shoes', subcategory: '스니커즈', colorName: '베이지', colorHex: '#b19d8a', seasons })
    mockApi.outfits = []
    mockApi.wardrobeItems = [shirt, knit, cream, ivory, navy, pants, denim, coat, shoes]
    const swaps: { input: Record<string, unknown>; targetItemId: string; itemIds: string[] }[] = []
    let paid = 0
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (query.includes('query OutfitReplacements')) {
        swaps.push(variables)
        const options = variables.targetItemId === knit.id ? [navy, ivory, cream] : []
        return route.fulfill({ json: { data: { outfitReplacements: options.map(item => ({
          itemId: item.id, headline: item.name + '와 데님', summary: item.name + '로 코트와 데님 사이에 밝은 색을 더했어요.',
          reasons: ['신발과 상의의 톤을 맞췄어요.'], brightness: item === navy ? 'darker' : 'lighter',
          warmer: item === cream, colorSchemeApplied: false,
        })) } } })
      }
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      paid++
      const { date, season } = variables.input
      const look = { date, season, ready: true, headline: '블루 셔츠와 슬랙스', items: [shirt, pants, coat, shoes],
        summary: '셔츠와 슬랙스로 단정하게 맞추고 스니커즈로 힘을 뺐어요.', style: null, reasons: [], profileSummary: [],
        model: 'fixture', source: 'ai', colorSchemeApplied: false }
      await route.fulfill({ json: { data: { todayOutfitRecommendation: { ...look, alternatives: [
        { ...look, headline: '니트와 데님', items: [knit, denim, coat, shoes], summary: '코트에 데님을 더해 데이트할 때 편하게 입을 수 있어요. 그레이 니트가 검은 코트와 짙은 데님 사이를 부드럽게 이어줘요.' },
        { ...look, headline: '네이비 셔츠와 데님', items: [navy, denim, coat, shoes] },
      ] } } } })
    })
    await page.goto('/#/plan')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const snap = (name: string) => page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled' })
    await button('AI 코디 추천').click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const field = page.getByRole('textbox', { name: '코디 요청' })
    await field.fill('검정 코트로 데이트룩 추천해줘')
    await field.press('Enter')
    await button('추천받기').click()
    // 최초 진입 애니메이션만 기다린 뒤 전환 직후와 안정된 위치를 모두 확인한다.
    const card = sheet.locator('.outfit-chat-card')
    await expect(button('코디 1')).toBeVisible()
    await card.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)))
    const positions = () => sheet.evaluate(node => {
      const top = (selector: string) => node.querySelector(selector)!.getBoundingClientRect().top
      return [top('[aria-label="추천 코디 선택"]'), top('[aria-label="옷별 교체"]'), top('[aria-label="설명 전체 보기"]')]
    })
    const original = await positions()
    await button('코디 3').click()
    await expect(button('네이비 셔츠 바꾸기')).toBeVisible()
    expect(await positions()).toEqual(original)
    await button('코디 2').click()
    await expect(button('그레이 니트 바꾸기')).toBeVisible()
    expect(await positions()).toEqual(original)
    expect(await card.evaluate(node => node.getAnimations().length)).toBe(0)
    await expect(field).toHaveCount(0)
    await expect(button('이 코디에 요청 추가')).toBeInViewport({ ratio: 1 })
    await expect(button('설명 전체 보기')).toBeInViewport({ ratio: 1 })
    await snap('compare')
    await button('그레이 니트 바꾸기').click()
    const picker = page.getByRole('dialog', { name: '상의 바꾸기' })
    await expect(button('더 밝게')).toBeVisible()
    await expect(picker.getByText('사용권 차감 없음')).toHaveCount(0)
    expect((await picker.boundingBox())!.height).toBeCloseTo((await sheet.boundingBox())!.height, 0)
    await expect(button('더 어둡게')).toBeVisible()
    await button('더 밝게').click()
    await expect(button('네이비 셔츠 미리보기')).toHaveCount(0)
    await button('크림 니트 미리보기').click()
    await snap('preview')
    await button('이 옷으로 바꾸기').click()
    await expect(button('크림 니트 바꾸기')).toBeFocused()
    await button('이 코디에 요청 추가').click()
    await field.fill('편안한 룩 추천해줘')
    await field.press('Enter')
    await button('취소').click()
    await expect(button('크림 니트 바꾸기')).toBeVisible()
    await expect(button('되돌리기')).toBeVisible()
    await button('코디 1').click()
    await expect(button('블루 셔츠 바꾸기')).toBeVisible()
    await expect(button('되돌리기')).toHaveCount(0)
    await button('코디 2').click()
    await expect(button('크림 니트 바꾸기')).toBeVisible()
    await button('되돌리기').click()
    await expect(button('그레이 니트 바꾸기')).toBeVisible()
    await button('스니커즈 바꾸기').click()
    await expect(page.getByText(/지금 조건에 맞는 다른 옷이 없어요/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(button('스니커즈 바꾸기')).toBeFocused()
    await button('코디 1').click()
    await button('이 코디에 요청 추가').click()
    await expect(field).toBeFocused()
    await field.fill('두 번째 코디에서 이너만 더 밝게')
    await field.press('Enter')
    await expect(button('아이보리 셔츠 미리보기')).toBeVisible()
    await button('교체 취소').click()
    await expect(button('코디 1')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('이 코디에 요청 추가')).toBeFocused()
    await button('이 코디에 요청 추가').click()
    await field.fill('두 번째 코디에서 이너만 더 밝게')
    await field.press('Enter')
    await expect(button('아이보리 셔츠 미리보기')).toBeVisible()
    await expect(button('네이비 셔츠 미리보기')).toHaveCount(0)
    await button('더 따뜻하게').click()
    await expect(button('크림 니트 미리보기')).toHaveAttribute('aria-pressed', 'true')
    await button('이 옷으로 바꾸기').click()
    await expect(button('코디 2')).toHaveAttribute('aria-pressed', 'true')
    await expect(sheet.getByText('크림 니트와 데님')).toBeVisible()
    await snap('applied')
    expect(swaps.map(row => row.targetItemId)).toEqual([knit.id, shoes.id, knit.id, knit.id])
    for (const { input, itemIds } of swaps) {
      expect(itemIds).toEqual([knit.id, denim.id, coat.id, shoes.id])
      expect(input).toMatchObject({ occasion: 'date', requiredItemIds: [coat.id], baseItemId: coat.id })
      expect(input).not.toHaveProperty('conversation')
    }
    expect(mockApi.outfits).toHaveLength(0)
    expect(mockApi.plannerEntries).toHaveLength(0)
    await button('오늘 일정에 담기').click()
    await button('코디북에 추가').click()
    const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
    await expect(save.getByRole('textbox', { name: '코디 이름' })).toHaveValue('크림 니트와 데님')
    await save.getByRole('button', { name: '미니멀', exact: true }).click()
    await save.getByRole('button', { name: '코디북에 저장', exact: true }).click()
    await expect(save).toHaveCount(0)
    const ids = [cream.id, denim.id, coat.id, shoes.id]
    expect(mockApi.plannerEntries[0].outfit?.items.map(item => item.wardrobeItemId)).toEqual(ids)
    expect(mockApi.outfits[0].items.map(item => item.wardrobeItemId)).toEqual(ids)
    expect(paid).toBe(1)
    expect(errors).toEqual([])
  })
}
