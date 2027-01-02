import { createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 요청을 확인한 뒤에만 추천하고 기존 후보 교체·복원·고정은 무료다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const seasons = ['spring', 'summer', 'autumn', 'winter']
    const coat = createWardrobeItem({ id: 'coat', category: 'outer', subcategory: '코트', name: '더플코트', colorName: '블랙', colorHex: '#111111', seasons })
    const parka = { ...coat, id: 'parka', name: '다운 점퍼', subcategory: '패딩', colorName: '차콜', colorHex: '#444444' }
    const top = createWardrobeItem({ name: '멜란지 풀오버', subcategory: '니트', colorName: '그레이', colorHex: '#adadad', seasons })
    const pants = { ...mockApi.wardrobeItems[1], name: '코듀로이 팬츠', seasons }
    const other = { ...pants, id: 'other', name: '와이드 팬츠', colorName: '블랙', colorHex: '#181818' }
    mockApi.wardrobeItems = [top, pants, coat, other, parka]

    const requests: Record<string, unknown>[] = []
    const swaps: { input: Record<string, unknown>; itemIds: string[]; targetItemId: string }[] = []
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (query.includes('query OutfitReplacements')) {
        swaps.push(variables)
        const candidate = variables.targetItemId === pants.id ? other : parka
        return route.fulfill({ json: { data: { outfitReplacements: [{
          itemId: candidate.id, headline: '니트와 ' + candidate.name, summary: '명암 차이를 줬어요.',
          reasons: [], brightness: null, warmer: false, colorSchemeApplied: true,
        }] } } })
      }
      if (query.includes('query PreviewCredits')) {
        const totalRemaining = 5 - requests.length
        return route.fulfill({ json: { data: { previewCredits: {
          totalRemaining, freeRemaining: totalRemaining, rewardRemaining: 0, capacity: 5,
          rewardMode: 'test', serverNow: new Date().toISOString(), nextRefillAt: null, pendingRewardSessionId: null,
        } } } })
      }
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      const { input } = variables
      requests.push(input)
      const primary = {
        date: input.date, season: input.season, ready: true, headline: '멜란지 니트와 코듀로이', summary: '밝은 니트와 어두운 팬츠가 대비돼요.',
        items: [top, pants, coat], reasons: [], style: null, colorSchemeApplied: true, model: 'fixture', source: 'ai', profileSummary: [],
      }
      const recommendation = requests.length === 1
        ? { ...primary, combinationCount: 2, alternatives: [{ ...primary, headline: '멜란지 니트와 와이드 팬츠', items: [top, other, coat], source: 'fallback' }] }
        : { ...primary, combinationCount: 1, headline: '니트와 패딩', items: [top, pants, parka], alternatives: [] }
      await route.fulfill({ json: { data: { todayOutfitRecommendation: recommendation } } })
    })

    await page.goto('/#/plan')
    await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    const button = (name: string) => sheet.getByRole('button', { name, exact: true })
    const send = async (message: string) => {
      if (!await input.count()) await button('이 코디에 요청 추가').click()
      await input.fill(message)
      await input.press('Enter')
    }
    const snap = (name: string) => page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled' })
    const message = '검은색 아우터로 해서 무채색 코디할래'
    const approve = button('추천받기')
    await expect(input).toBeVisible()
    await snap('intro')
    await send(message)
    await expect(approve).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByText('보유 5개 → 사용 후 4개')).toBeVisible()
    await expect(sheet.getByText(message, { exact: true })).toBeVisible()
    await snap('confirm')
    await button('취소').click()
    await expect(input).toHaveValue(message)
    expect(requests).toHaveLength(0)
    await input.press('Enter')
    await approve.click()
    await expect(button('코디 1')).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toEqual([expect.objectContaining({
      colorScheme: 'achromatic', strictColorScheme: true, requiredItemIds: [coat.id], includeAlternatives: true,
    })])
    expect(requests[0].conversation).toEqual([message])
    expect(requests[0].previousItemIds).toBeUndefined()
    await snap('result')
    await expect(input).toHaveCount(0)
    await send('바지만 바꿔 줘')
    await button('이 옷으로 바꾸기').click()
    await expect(button('코디 1')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('와이드 팬츠 바꾸기')).toBeVisible()
    await button('되돌리기').click()
    await expect(button('코듀로이 팬츠 바꾸기')).toBeVisible()
    await send('2번 코디로')
    await expect(button('코디 2')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('와이드 팬츠 바꾸기')).toBeVisible()
    await expect(button('더플코트 고정')).toBeDisabled()
    await expect(button('멜란지 풀오버 바꾸기')).toBeVisible()
    await expect(approve).toHaveCount(0)
    await expect(sheet.locator('p').filter({ hasText: '2번 코디로' })).toBeVisible()
    await expect(button('이전 코디')).toBeInViewport({ ratio: 1 })
    await snap('swap')
    await send('이전 코디로 복원')
    await expect(button('코디 1')).toHaveAttribute('aria-pressed', 'true')
    await send('니트랑 바지는 유지해 줘')
    await expect(button('고정 풀기')).toBeVisible()
    await expect(button('코디 2')).toBeDisabled()
    await send('좀 더 밝게')
    await expect(approve).toBeVisible()
    await button('취소').click()
    await expect(button('고정 풀기')).toBeVisible()
    await send('코트 말고 패딩으로 바꿔 줘')
    await expect(button('다운 점퍼 미리보기')).toBeVisible()
    await button('이 옷으로 바꾸기').click()
    await expect(button('다운 점퍼 바꾸기')).toBeVisible()
    expect(swaps).toHaveLength(2)
    expect(swaps[0].input.baseItemId).toBe(coat.id)
    expect(swaps[1]).toMatchObject({ targetItemId: coat.id, itemIds: [top.id, pants.id, coat.id],
      input: { colorScheme: 'achromatic', strictColorScheme: true } })
    expect(swaps[1].input).not.toHaveProperty('conversation')
    await send('좀 더 차분하게 추천해줘')
    await button('메시지 수정').click()
    await expect(input).toHaveValue('좀 더 차분하게 추천해줘')
    await send('편안한 룩 추천해줘')
    await expect(approve).toBeVisible()
    expect(requests).toHaveLength(1)
    await expect(sheet.getByText('보유 4개 → 사용 후 3개')).toBeVisible()
    await snap('next')
    await approve.click()
    await expect(button('다운 점퍼 고정')).toBeDisabled()
    expect(requests).toHaveLength(2)
    expect(requests[1]).toMatchObject({ colorScheme: 'achromatic', continueConversation: true })
    expect(requests[1].requiredItemIds).toEqual(expect.arrayContaining([top.id, pants.id, parka.id]))
    expect(requests[1].excludedItemIds).toContain(coat.id)
    expect(requests[1].requiredItemIds).not.toContain(coat.id)
    expect(requests[1].conversation).toEqual(['2번 코디로', '이전 코디로 복원', '니트랑 바지는 유지해 줘', '편안한 룩 추천해줘'])
    expect(requests[1].previousItemIds).toEqual([top.id, pants.id, parka.id])
    expect(JSON.stringify(requests)).not.toContain('좀 더 밝게')
  })
}

test('옷을 지정하지 않아도 대화 안에서 검정색과 남성적인 분위기를 확인한 뒤 추천한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const seasons = ['spring', 'summer', 'autumn', 'winter']
  const top = { ...mockApi.wardrobeItems[0], name: '옥스퍼드 셔츠', colorName: '화이트', seasons }
  const pants = { ...mockApi.wardrobeItems[1], name: '스트레이트 슬랙스', colorName: '블랙', colorHex: '#151515', seasons }
  const coat = createWardrobeItem({ id: 'coat', category: 'outer', name: '테일러드 재킷', colorName: '블랙', colorHex: '#191919', seasons })
  mockApi.wardrobeItems = [top, pants, coat]
  const requests: unknown[] = []
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const input = sheet.getByRole('textbox', { name: '코디 요청' })
  await expect(input).toBeVisible()
  await input.click({ trial: true })
  const inputY = (await input.boundingBox())!.y
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('query PreviewCredits')) await gate
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    const { input } = variables
    requests.push(input)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date: input.date, season: input.season, ready: true, combinationCount: 1, headline: '검정 재킷과 슬랙스',
      summary: '재킷의 어깨선과 일자로 떨어지는 바지선이 이어져요.', items: [top, pants, coat],
      reasons: [], profileSummary: [], style: null, source: 'ai', model: 'fixture', alternatives: [], colorSchemeApplied: false,
    } } } })
  })
  const text = '검정색으로 해서 남성적 코디해줘'
  await input.fill(text)
  await input.press('Enter')
  try {
    await expect(sheet.getByText(text)).toBeVisible()
    await expect(input).toBeDisabled()
    // 전송 직후 입력창이 대기 화면으로 교체되므로 새 요소의 위치를 확인한다.
    await expect.poll(async () => (await input.boundingBox())?.y).toBeCloseTo(inputY, 0)
    await page.screenshot({ path: testInfo.outputPath('pending.png') })
  } finally {
    release()
  }
  await expect(sheet.getByRole('heading', { name: /검정색 · 남성적/ })).toBeVisible()
  await expect(sheet.getByText(/직선적인 핏/)).toBeVisible()
  expect(requests).toHaveLength(0)
  await page.screenshot({ path: testInfo.outputPath('mood.png') })
  await sheet.getByRole('button', { name: '추천받기', exact: true }).click()
  await expect(sheet.getByRole('heading', { name: '검정 재킷과 슬랙스' })).toBeVisible()
  expect(requests).toEqual([expect.objectContaining({
    mood: 'masculine', requiredItemIds: [], preferredColorItemIds: expect.arrayContaining([coat.id, pants.id]),
  })])
  await page.screenshot({ path: testInfo.outputPath('styled.png') })
})

test('자유로운 상황 요청과 같은 조건의 후속 의견을 구분하고 이전 답변은 스크롤로 다시 읽는다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // 실행 날짜에 관계없이 처음 받은 코디를 그대로 입을 수 있는 옷장이다.
  mockApi.wardrobeItems = mockApi.wardrobeItems.map(item => ({ ...item, seasons: ['spring', 'summer', 'autumn', 'winter'] }))
  const first = '첫 소개팅인데 너무 꾸민 티는 안 났으면 좋겠어'
  const followup = '그대로 입고 저녁에 공연도 보러 갈 거야'
  const replies = ['첫 만남이라면 셔츠 소매를 한 번 접어 보세요. 조금 더 편안한 인상을 줘요.', '공연까지 본다면 셔츠를 바지 밖으로 빼서 앉을 때도 편하게 입어 보세요.']
  const requests: { conversation: string[]; previousItemIds?: string[] }[] = []
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    requests.push(variables.input)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date: variables.input.date, season: variables.input.season, ready: true, combinationCount: 1,
      headline: '셔츠와 팬츠', summary: replies[requests.length - 1], items: mockApi.wardrobeItems,
      reasons: ['셔츠와 팬츠의 밝기가 달라 상하의가 구분돼요.'], profileSummary: [], style: null,
      source: 'ai', model: 'fixture', alternatives: [], colorSchemeApplied: false,
    } } } })
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const send = async (message: string) => {
    const field = sheet.getByRole('textbox', { name: '코디 요청' })
    if (!await field.count()) await sheet.getByRole('button', { name: '이 코디에 요청 추가' }).click()
    await field.fill(message)
    await field.press('Enter')
  }
  const approve = sheet.getByRole('button', { name: '추천받기', exact: true })
  await send('안녕')
  await expect(sheet.getByText(/오늘 어디 가세요/)).toBeVisible()
  await send(first)
  await expect(approve).toBeVisible()
  const detail = '낮에는 공원도 걸을 거야'
  await send(detail)
  await expect(sheet.getByText('함께 반영할 요청 · ' + first)).toBeVisible()
  await expect(approve).toBeVisible()
  expect(requests).toHaveLength(0)
  await approve.click()
  await expect(sheet.getByText(replies[0], { exact: true })).toBeVisible()
  await send(followup)
  await expect(approve).toBeVisible()
  expect(requests).toHaveLength(1)
  await approve.click()
  await expect(sheet.getByText(replies[1], { exact: true })).toBeInViewport()
  expect(requests[0].conversation).toEqual([first, detail])
  expect(requests[1].conversation).toEqual([first, detail, followup])
  expect(requests[1]).toMatchObject({ requiredItemIds: mockApi.wardrobeItems.map(item => item.id) })
  await expect(sheet.getByText('안녕', { exact: true })).toHaveCount(1)
  expect(requests[1].previousItemIds).toEqual(mockApi.wardrobeItems.map(item => item.id))
  await page.screenshot({ path: testInfo.outputPath('answer.png'), animations: 'disabled' })
  const prior = sheet.getByText(first, { exact: true })
  await prior.scrollIntoViewIfNeeded()
  await expect(prior).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('thread.png'), animations: 'disabled' })
  await send('왜 이 조합이야?')
  await expect(sheet.getByText(/셔츠와 팬츠의 밝기/)).toBeInViewport()
  await expect(approve).toHaveCount(0)
  expect(requests).toHaveLength(2)
})

for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) {
  test(`${width}px: 출근룩과 데이트룩을 구분하고 직접 고른 옷과 자동 비교 후보를 다르게 보낸다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const seasons = ['spring', 'summer', 'autumn', 'winter']
    const jacket = createWardrobeItem({ id: 'jacket', category: 'outer', name: '테일러드 재킷', subcategory: '재킷', colorHex: '#171717', colorName: '블랙', seasons })
    const coat = { ...jacket, id: 'coat', name: '울 코트', subcategory: '코트' }
    const top = { ...mockApi.wardrobeItems[0], name: '옥스퍼드 셔츠', seasons }
    const pants = { ...mockApi.wardrobeItems[1], name: '스트레이트 슬랙스', seasons }
    mockApi.wardrobeItems = [coat, jacket, top, pants]
    const sent: Record<string, unknown>[] = []
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
      const { input } = variables
      sent.push(input)
      const work = input.occasion === 'work'
      await route.fulfill({ json: { data: { todayOutfitRecommendation: {
        date: input.date, season: input.season, ready: true, combinationCount: 1, items: [top, pants, jacket],
        headline: work ? '셔츠와 슬랙스' : '검정 재킷과 셔츠', summary: work ? '셔츠를 슬랙스 안에 넣어 단정하게 입어 보세요.' : '데이트에는 재킷을 열어 셔츠가 살짝 보이게 입어 보세요.',
        reasons: [], profileSummary: [], style: null, model: 'fixture', source: 'ai', alternatives: [], colorSchemeApplied: false,
      } } } })
    })
    await page.goto('/#/plan')
    const open = page.getByRole('button', { name: 'AI 코디 추천', exact: true })
    await open.click()
    const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
    const button = (name: string) => sheet.getByRole('button', { name, exact: true })
    const input = sheet.getByRole('textbox', { name: '코디 요청' })
    const snap = (name: string) => page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled' })
    await expect(button('옷 선택')).toBeInViewport({ ratio: 1 })
    await expect(button('계절 선택')).toBeInViewport({ ratio: 1 })
    await expect(button('오늘 날씨로 바로 추천')).toBeInViewport({ ratio: 1 })
    await expect(input).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByText('이렇게 말해 보세요')).toHaveCount(0)
    await expect(button('출근룩 만들어 줘')).toHaveCount(0)
    await expect(input).toHaveAttribute('placeholder', '출근룩 만들어 줘')
    const sheetHeight = (await sheet.boundingBox())!.height
    await snap('start')
    await input.fill('출근룩 만들어 줘')
    await expect(input).toHaveValue('출근룩 만들어 줘')
    await button('옷 선택').click()
    const search = sheet.getByRole('searchbox', { name: '내 옷 검색' })
    await search.fill('검정')
    await expect(button('옥스퍼드 셔츠')).toHaveCount(0)
    expect((await sheet.boundingBox())!.height).toBeCloseTo(sheetHeight, 0)
    await snap('wardrobe')
    await page.keyboard.press('Escape')
    await expect(button('옷 선택')).toBeFocused()
    await expect(input).toHaveValue('출근룩 만들어 줘')
    await button('옷 선택').click()
    await button('테일러드 재킷').click()
    await expect(sheet.getByText('테일러드 재킷', { exact: true })).toBeVisible()
    await expect(button('추천받기')).toBeVisible()
    expect(sent).toHaveLength(0)
    await expect(sheet.getByRole('heading', { name: /출근룩/ })).toBeVisible()
    await button('메시지 수정').click()
    await input.fill('출근룩만들어줘')
    await input.press('Enter')
    await expect(sheet.getByRole('heading', { name: /출근룩/ })).toBeVisible()
    await snap('work')
    await button('추천받기').click()
    await expect(button('테일러드 재킷 고정')).toBeDisabled()
    expect(sent[0]).toMatchObject({ occasion: 'work', requiredItemIds: [jacket.id], baseItemId: jacket.id })
    await button('AI 코디 추천 닫기').click()
    await open.click()
    const date = '검정색아우터로 기반 데이트룩 만들어줘'
    await input.fill(date)
    await input.press('Enter')
    await expect(sheet.getByRole('heading', { name: /데이트룩/ })).toBeVisible()
    await expect(sheet.getByText('AI가 선택')).toBeVisible()
    await expect(button('울 코트')).toHaveAttribute('aria-pressed', 'false')
    await button('울 코트').click()
    await expect(button('울 코트')).toHaveAttribute('aria-pressed', 'true')
    await button('AI가 선택').click()
    await expect(button('AI가 선택')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('추천받기')).toBeInViewport({ ratio: 1 })
    await snap('date')
    expect(sent).toHaveLength(1)
    await button('추천받기').click()
    await expect(button('테일러드 재킷 바꾸기')).toBeVisible()
    expect(sent[1]).toMatchObject({ occasion: 'date', conversation: [date], candidateItemIds: ['coat', 'jacket'], requiredItemIds: [] })
    expect(sent[1].baseItemId).toBeUndefined()
    await snap('result')

    await button('새 요청').click()
    const comfort = '편안한 출근룩 추천해줘'
    await input.fill(comfort)
    await input.press('Enter')
    await expect(sheet.getByRole('heading', { name: /편안한 출근룩/ })).toBeVisible()
    await expect(button('추천받기')).toBeInViewport({ ratio: 1 })
    await snap('comfortable-work')
    expect(sent).toHaveLength(2)
    await button('추천받기').click()
    await expect(button('테일러드 재킷 바꾸기')).toBeVisible()
    expect(sent[2]).toMatchObject({ occasion: 'work', comfortPreferred: true, conversation: [comfort], requiredItemIds: [] })
    expect(sent[2].candidateItemIds).toBeUndefined()
    expect(sent[2].baseItemId).toBeUndefined()
  })
}

test('320px: 새 요청은 팝업을 유지하고 이전 메시지와 직접 고른 옷을 다음 요청에서 제외한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.wardrobeItems = mockApi.wardrobeItems.map(item => ({ ...item, seasons: ['spring', 'summer', 'autumn', 'winter'] }))
  const shirt = mockApi.wardrobeItems[0]
  const requests: Record<string, unknown>[] = []
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    const { input } = variables
    requests.push(input)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date: input.date, season: input.season, ready: true, combinationCount: 1, items: mockApi.wardrobeItems,
      headline: '셔츠와 팬츠', summary: '셔츠 소매를 한 번 접어 보세요.', reasons: [], profileSummary: [],
      style: null, source: 'ai', model: 'fixture', alternatives: [], colorSchemeApplied: false,
    } } } })
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const button = (name: string) => sheet.getByRole('button', { name, exact: true })
  const input = sheet.getByRole('textbox', { name: '코디 요청' })
  const start = button('새 요청')
  await expect(start).toHaveCount(0)
  await input.fill('출근룩으로 입을래')
  await button('옷 선택').click()
  await button(shirt.name).click()
  await button('추천받기').click()
  await expect(button(shirt.name + ' 고정')).toBeDisabled()
  expect(requests[0]).toMatchObject({ requiredItemIds: [shirt.id] })
  await button('이 코디에 요청 추가').click()
  await input.fill('좀 더 밝게')
  await input.press('Enter')
  await expect(button('추천받기')).toBeVisible()
  await expect(start).toBeInViewport({ ratio: 1 })
  const title = await sheet.locator('header h2').boundingBox()
  expect(title!.x + title!.width).toBeLessThanOrEqual((await start.boundingBox())!.x)
  await page.screenshot({ path: testInfo.outputPath('new-conversation.png'), animations: 'disabled' })
  await input.fill('작성 중인 문장')
  await start.click()
  await expect(sheet.getByRole('heading', { name: '오늘 뭐 입지?' })).toBeVisible()
  await expect(input).toHaveValue('')
  await expect(start).toHaveCount(0)
  expect(requests).toHaveLength(1)
  const message = '주말에 전시 보러 갈래'
  await input.fill(message)
  await input.press('Enter')
  await expect(button('이전 대화')).toHaveCount(0)
  await button('추천받기').click()
  await expect(button(shirt.name + ' 바꾸기')).toBeVisible()
  expect(requests).toHaveLength(2)
  expect(requests[1]).toMatchObject({ conversation: [message], requiredItemIds: [] })
  expect(requests[1].previousItemIds).toBeUndefined()
  expect(requests[1].baseItemId).toBeUndefined()
})

test('이 코디에 요청 추가는 데이트 목적을 유지하고 새 요청은 같은 문장으로도 이전 맥락을 비운다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const messages = ['데이트룩 추천해줘', '좀 더 편하게 해줘', '편안한 룩 추천해줘', '편안한 룩 추천해줘', '좀 더 밝게 해줘']
  const scopes = [null, 'continue', 'continue', null, 'continue']
  const requests: Record<string, unknown>[] = []
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    expect(query).toContain('conversationScope')
    const index = requests.length
    requests.push(variables.input)
    await route.fulfill({ json: { data: { todayOutfitRecommendation: {
      date: variables.input.date, season: variables.input.season, ready: true, combinationCount: 1,
      conversationScope: scopes[index], items: mockApi.wardrobeItems, headline: '셔츠와 팬츠',
      summary: ['데이트에는 셔츠를 입어 보세요.', '많이 걷는 데이트라면 운동화가 편해요.', '편한 데이트룩으로 골랐어요.', '편하게 입을 땐 셔츠를 열어 입어 보세요.', '밝은 상의를 골랐어요.'][index],
      reasons: [], profileSummary: [], style: null, source: 'ai', model: 'fixture', alternatives: [], colorSchemeApplied: false,
    } } } })
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  for (const [index, message] of messages.entries()) {
    if (index === 3) await sheet.getByRole('button', { name: '새 요청' }).click()
    const field = sheet.getByRole('textbox', { name: '코디 요청' })
    if (!await field.count()) await sheet.getByRole('button', { name: '이 코디에 요청 추가' }).click()
    await field.fill(message)
    await field.press('Enter')
    const approve = sheet.getByRole('button', { name: '추천받기', exact: true })
    await expect(approve).toBeVisible()
    expect(requests).toHaveLength(index)
    await approve.click()
    await expect(sheet.getByText(['추천 코디 1개', '이어서 추천한 코디 1개', '이어서 추천한 코디 1개', '추천 코디 1개', '이어서 추천한 코디 1개'][index], { exact: true })).toBeVisible()
    if (index === 2) await page.screenshot({ path: testInfo.outputPath('fresh.png'), animations: 'disabled' })
  }
  expect(requests[1]).toMatchObject({ occasion: 'date', comfortPreferred: true, conversation: messages.slice(0, 2) })
  expect(requests[2]).toMatchObject({ occasion: 'date', continueConversation: true, comfortPreferred: true, conversation: messages.slice(0, 3) })
  expect(requests[3]).toMatchObject({ occasion: 'casual', comfortPreferred: true, conversation: [messages[3]] })
  expect(requests[3].previousItemIds).toBeUndefined()
  expect(requests[3].continueConversation).toBeUndefined()
  expect(requests[4]).toMatchObject({ occasion: 'casual', comfortPreferred: true, conversation: messages.slice(3) })
  await expect(sheet.getByText(messages[0], { exact: true })).toHaveCount(0)
})

test('스트리드 한 단어도 스트릿으로 확인하고 원문과 분위기를 함께 보낸다', async ({ page, mockApi }, testInfo) => {
  const lead = '후드에 카고 팬츠를 입으면 운동복 느낌은 덜하고 스트릿 룩에 더 가까워져요.'
  const palette = '블랙 패딩이 차분해서 레드 비니 하나로도 포인트가 돼요.'
  const seasons = ['spring', 'summer', 'autumn', 'winter']
  mockApi.wardrobeItems = [
    ...['후드', '카고 팬츠', '패딩', '스니커즈', '비니'].map((name, i) => createWardrobeItem({
      id: 'street-' + i, name, subcategory: name, seasons,
      category: ['top', 'bottom', 'outer', 'shoes', 'accessory'][i],
      colorHex: i === 4 ? '#df2b34' : '#242424', colorName: i === 4 ? '레드' : '블랙',
    })),
    createWardrobeItem({ id: 'tee', name: '맨투맨', seasons }),
  ]
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const input = sheet.getByRole('textbox', { name: '코디 요청' })
  await input.fill('스트리드')
  await input.press('Enter')
  await expect(sheet.getByRole('heading', { name: /오늘 · 스트릿 ·/ })).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('street.png') })
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    const { date, season } = variables.input
    const look = {
      date, season, ready: true, combinationCount: 2, headline: '후드 코디', summary: lead + ' ' + palette,
      items: mockApi.wardrobeItems.slice(0, 5), reasons: [], profileSummary: [], style: null,
      source: 'ai', model: 'fixture', colorSchemeApplied: true,
    }
    await route.fulfill({ json: { data: { todayOutfitRecommendation: { ...look, alternatives: [{
      ...look, headline: '맨투맨 코디', items: [mockApi.wardrobeItems[5], ...look.items.slice(1)],
      summary: '맨투맨에 카고 팬츠를 입으면 한결 가벼워 보여요.',
    }] } } } })
  })
  const sent = page.waitForRequest(req => req.url().endsWith('/graphql') &&
    req.postDataJSON()?.query?.includes('query TodayOutfitRecommendation'))
  await sheet.getByRole('button', { name: '추천받기', exact: true }).click()
  expect((await sent).postDataJSON().variables.input).toMatchObject({ mood: 'street', conversation: ['스트리드'] })
  await expect(sheet.getByRole('heading', { name: '후드 코디' })).toBeVisible()
  await expect(sheet.getByText(lead, { exact: true })).toBeVisible()
  await sheet.getByRole('button', { name: '설명 전체 보기' }).click()
  const details = page.getByRole('dialog', { name: '이 조합을 추천한 이유' })
  await expect(details.getByRole('listitem')).toHaveCount(1)
  await expect(details.getByRole('listitem').getByText(palette, { exact: true })).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('street-reason.png') })
})

test('비니를 직접 고른 추천에서는 각 코디의 스타일링 포인트를 사진 아래와 기록에 표시한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const seasons = ['spring', 'summer', 'autumn', 'winter']
  const beanie = createWardrobeItem({ id: 'beanie', name: '울 비니 멀티그린', category: 'accessory', subcategory: '비니', seasons })
  const knit = createWardrobeItem({ id: 'knit', name: '버터 니트', seasons })
  const denim = createWardrobeItem({ id: 'denim', name: '데님', category: 'bottom', seasons })
  const hoodie = createWardrobeItem({ id: 'hoodie', name: '후드', seasons })
  mockApi.wardrobeItems = [beanie, knit, denim, hoodie]
  const coat = createWardrobeItem({ id: 'coat', name: '코트', category: 'outer', seasons })
  mockApi.wardrobeItems.push(coat)
  const point = '비니의 캐주얼한 느낌을 살리기 위해 데님을 골랐습니다. 상의는 부드러운 니트를 매치해 비니와 질감을 맞췄습니다.'
  const other = '비니에 후드를 매치해 편안한 분위기를 살렸습니다. 데님으로 가볍게 마무리했습니다.'
  const requests: string[] = []
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query TodayOutfitRecommendation')) return route.fallback()
    const { date, season, baseItemId } = variables.input
    requests.push(baseItemId)
    const look = {
      date, season, ready: true, combinationCount: 2, headline: '울 비니 멀티그린 중심 코디',
      items: [knit, denim, beanie], summary: '이전 요약', reasons: [], selectionCriteria: null,
      stylingPoint: point, profileSummary: [], style: null, source: 'ai', model: 'fixture', colorSchemeApplied: true,
    }
    await route.fulfill({ json: { data: { todayOutfitRecommendation: { ...look, alternatives: [
      { ...look, items: [hoodie, denim, beanie], stylingPoint: other },
      { ...look, items: [knit, denim, coat, beanie], stylingPoint: null },
    ] } } } })
  })
  await page.goto('/#/plan')
  await page.getByRole('button', { name: 'AI 코디 추천', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '오늘의 AI 코디 추천' })
  const button = (name: string) => sheet.getByRole('button', { name, exact: true })
  await button('옷 선택').click()
  await button(beanie.name).click()
  await button('추천받기').click()
  await expect(button(beanie.name + ' 고정')).toBeDisabled()
  await expect(sheet.getByText(point)).toBeVisible()
  await expect(button('설명 전체 보기')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('beanie.png'), animations: 'disabled' })
  await button('코디 2').click()
  await expect(sheet.getByText(other)).toBeVisible()
  await expect(sheet.getByText(point)).toHaveCount(0)
  await button('코디 3').click()
  await expect(button('코트 바꾸기')).toBeVisible()
  await expect(button('설명 전체 보기')).toHaveCount(0)
  await expect(sheet.getByText(/스타일링 포인트|이전 요약/)).toHaveCount(0)
  await button('추천 기록 보기').click()
  await page.getByRole('button', { name: /비니 멀티그린 중심 코디 추천 설명 열기/ }).first().click()
  await expect(page.getByRole('dialog', { name: '스타일링 포인트' })).toBeVisible()
  expect(requests).toEqual([beanie.id])
})
