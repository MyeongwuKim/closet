import { test, expect, createOutfit } from './support/fixture'

test.describe('주간 플래너 터치 이동', () => {
  test.use({ hasTouch: true })
  test('높이가 큰 오늘 행의 코디를 다음 날짜로 드래그해도 날짜와 저장 대상을 맞춘다', async ({ page, mockApi }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.setFixedTime(new Date('2026-12-02T03:00:00Z'))
    const sourceDate = '2026-12-02'
    const targetDate = '2026-12-03'
    const weekStartsOn = '2026-11-30'
    const outfit = createOutfit({ name: '옮길 코디' })
    const source = { date: sourceDate, title: outfit.name, wornAt: null, occasion: null, weatherSummary: null, temperatureC: null, outfit: { ...outfit, plannerOnly: true } }
    mockApi.plannerEntries = [source]
    const moves: unknown[] = []
    // 빈 다음 날짜로 이동하는 이 사례의 모의 서버 응답만 제공한다.
    await page.route('**/graphql', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const request = route.request().postDataJSON() as { query: string; variables: { input: unknown } }
      if (!request.query.includes('mutation MovePlannerEntry')) return route.fallback()
      moves.push(request.variables.input)
      mockApi.plannerEntries = [{ ...source, date: targetDate }]
      await route.fulfill({ json: { data: { movePlannerEntry: { id: 'week-test', weekStartsOn, entries: mockApi.plannerEntries } } } })
    })
    await page.goto('/plan?view=week')
    const sourceRow = page.locator(`[data-plan-date="${sourceDate}"]`)
    const targetRow = page.locator(`[data-plan-date="${targetDate}"]`)
    const handle = sourceRow.getByRole('button', { name: '수요일 코디 위치 옮기기' })
    await expect(handle).toBeEnabled()
    const start = (await handle.boundingBox())!
    const target = (await targetRow.boundingBox())!
    expect((await sourceRow.boundingBox())!.height).toBeGreaterThan(target.height)
    const x = start.x + start.width / 2
    const y = start.y + start.height / 2
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    // 주간 행의 TouchBackend가 긴 누름 뒤 드래그를 시작하도록 기다린다.
    await page.waitForTimeout(180)
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 16, y }] })
    await expect(page.locator('.plan-week-drag-preview')).toBeVisible()
    for (const progress of [.25, .5, .75, 1]) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
        x: x - 16 + (target.x + target.width / 2 - x + 16) * progress,
        y: y + (target.y + target.height * .78 - y) * progress,
      }] })
    }
    await expect(targetRow).toHaveAttribute('data-drop-target', 'true')
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: target.x + target.width / 2, y: target.y + target.height * .9 }] })
    await expect(targetRow.getByText(outfit.name)).toBeVisible()
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => moves).toEqual([{ weekStartsOn, sourceDate, targetDate }])
    await expect(targetRow.getByText(outfit.name)).toBeVisible()
    await expect(sourceRow.getByText('코디 미정')).toBeVisible()
  })
})

test('주간 날짜 상세에서 뒤로 가면 열었던 주를 유지한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-11-06T12:00:00Z'))
  const date = '2026-10-28'
  const outfit = createOutfit({ name: '지난주 수요일 코디' })
  mockApi.plannerEntries = [{
    date,
    title: outfit.name,
    occasion: null,
    weatherSummary: null,
    temperatureC: null,
    outfit: { ...outfit, plannerOnly: true },
  }]
  await page.goto('/plan?view=week')
  await page.getByRole('button', { name: '이전 주' }).click()
  const previousWednesday = page.locator(`[data-plan-date="${date}"]`).getByRole('link')
  await expect(previousWednesday.getByTitle('테스트 셔츠', { exact: true })).toBeVisible()
  await previousWednesday.click()
  const detail = page.getByRole('dialog', { name: `${outfit.name} 상세` })
  await detail.getByRole('button', { name: '플래너로 돌아가기' }).click()
  await expect(page.getByRole('radio', { name: '주간' })).toHaveAttribute('aria-checked', 'true')
  await expect(previousWednesday).toBeVisible()
})

test('월간 보기에서 같은 주로 돌아와도 저장한 코디가 주간에 표시된다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-11-06T12:00:00Z'))
  const date = '2026-11-04'
  const outfit = createOutfit({ name: '수요일 코디' })
  mockApi.plannerEntries = [{
    date,
    title: outfit.name,
    occasion: null,
    weatherSummary: null,
    temperatureC: null,
    outfit: { ...outfit, plannerOnly: true },
  }]

  await page.goto('/plan?view=week')
  const viewToggle = page.getByRole('radiogroup', { name: '플래너 보기 방식' })
  const wednesdayRow = page.locator(`[data-plan-date="${date}"]`)
  await expect(wednesdayRow.getByTitle('테스트 셔츠', { exact: true })).toBeVisible()

  await viewToggle.getByRole('radio', { name: '월간' }).click()
  await expect(page.getByRole('link', { name: `${date}, ${outfit.name}` })).toBeVisible()
  await viewToggle.getByRole('radio', { name: '주간' }).click()
  await expect(wednesdayRow.getByTitle('테스트 셔츠', { exact: true })).toBeVisible()
})

test('주간 플래너에 코디를 배치하고 비운 상태가 새로고침 후에도 유지된다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  mockApi.outfits = [createOutfit({ id: '507f1f77bcf86cd799439011', name: '주간 테스트 코디' })]

  await page.goto('/plan?view=week')
  await expect(page.getByRole('radiogroup', { name: '플래너 보기 방식' }).getByRole('radio', { name: '주간' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()

  let editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  await expect(editor).toBeVisible()
  let firstDay = editor.getByLabel('설정할 요일').getByRole('button').first()
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
  await expect(editor.getByRole('region', { name: '선택 날짜 착장' })).toContainText('착장 미리보기')
  await expect(editor.getByRole('group', { name: '주간 코디 카드 스택' }).locator('[data-top]')).toContainText('주간 테스트 코디')
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
  await editor.getByRole('button', { name: '월요일에 담기', exact: true }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  expect(mockApi.operations).toContain('SetPlannerEntry')
  await expect(editor.getByRole('button', { name: '다음 미정일', exact: true })).toBeEnabled()
  await editor.getByRole('button', { name: '다음 미정일', exact: true }).click()
  await expect(editor.getByLabel('설정할 요일').getByRole('button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(editor.getByRole('button', { name: '화요일에 담기', exact: true })).toBeEnabled()
  expect(mockApi.operations.filter((operation) => operation === 'SetPlannerEntry')).toHaveLength(1)

  await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
  await page.reload()
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()

  editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  firstDay = editor.getByLabel('설정할 요일').getByRole('button').first()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)

  const currentStage = editor.getByRole('region', { name: '선택 날짜 착장' })
  await expect(currentStage).toContainText('이 날짜의 착장')
  await editor.getByRole('button', { name: '전체 목록', exact: true }).click()
  const list = editor.getByRole('group', { name: '배정할 코디 목록' })
  await expect(list.getByRole('button', { name: '현재 배정된 주간 테스트 코디', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await list.getByRole('button', { name: '주간 테스트 코디', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '주간 테스트 코디 코디 상세', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '주간 코디 편집으로 돌아가기' }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  expect(mockApi.operations.filter((operation) => operation === 'SetPlannerEntry')).toHaveLength(1)
  await editor.getByRole('button', { name: '미리보기 취소', exact: true }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  expect(mockApi.operations).not.toContain('ClearPlannerEntry')
  const clearButton = editor.getByRole('button', { name: '코디 비우기', exact: true })
  await clearButton.click()
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
  await expect(currentStage).toContainText('착장 미리보기')

  await editor.getByRole('button', { name: '월요일에 담기', exact: true }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  const searchButton = editor.getByRole('button', { name: '코디 검색', exact: true })
  const filterButton = editor.getByRole('button', { name: '코디북 필터', exact: true })
  await expect(clearButton).toBeEnabled()
  await expect(searchButton).toBeVisible()
  await expect(filterButton).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('weekly-outfit-actions.png'), animations: 'disabled' })

  await clearButton.click()
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
  await expect(clearButton).toHaveCount(0)
  expect(mockApi.operations.filter((operation) => operation === 'ClearPlannerEntry')).toHaveLength(2)

  await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
  await page.reload()
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()
  await expect(page.getByRole('dialog', { name: '주간 코디 편집' }).getByLabel('설정할 요일').getByRole('button').first())
    .toHaveAttribute('aria-label', /저장된 코디 없음/)
})

test('주간 편집에서는 착용 완료 날짜를 옮기거나 빠르게 비울 수 없다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-11-06T12:00:00Z'))
  const date = '2026-11-02'
  const outfit = createOutfit({ id: '507f1f77bcf86cd799439012', name: '월요일에 입은 코디' })
  const wornEntry = {
    date, title: outfit.name, occasion: null, weatherSummary: null, temperatureC: null,
    wornAt: `${date}T10:00:00Z`, wearFeeling: 'cold' as const, wearTemperatureC: 12,
    outfit: { ...outfit, plannerOnly: true },
  }
  mockApi.plannerEntries = [wornEntry]

  await page.goto('/plan?view=week')
  await expect(page.getByRole('button', { name: '월요일은 착용 완료하여 옮길 수 없어요' })).toBeDisabled()
  await expect(page.getByText('착용 완료 날짜를 포함한 범위는 옮길 수 없어요.')).toBeVisible()
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  await expect(editor.getByText('코디를 바꾸거나 비우려면 날짜 상세에서 먼저 착용을 취소해주세요.')).toBeVisible()
  await expect(editor.getByRole('button', { name: '코디 비우기', exact: true })).toHaveCount(0)
  expect(mockApi.operations).not.toContain('ClearPlannerEntry')
  expect(mockApi.operations).not.toContain('MovePlannerEntry')
  expect(mockApi.plannerEntries).toEqual([wornEntry])
})

test('주간 편집에서는 예정만 배정하고 다음 미정일을 선택한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+09:00'))
  mockApi.outfits = Array.from({ length: 5 }, (_, index) => createOutfit({
    id: `week-look-${index}`, name: `편집 코디 ${index + 1}`, seasons: index % 2 === 0 ? ['winter'] : ['spring'],
    createdAt: `2026-11-${20 - index}T00:00:00Z`,
  }))
  await page.goto('/plan?view=week&date=2026-11-30')
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  const days = editor.getByRole('group', { name: '설정할 요일' }).getByRole('button')
  const stage = editor.getByRole('region', { name: '선택 날짜 착장' })
  const stack = editor.getByRole('group', { name: '주간 코디 카드 스택' })
  const topCard = stack.locator('[data-top]')
  await expect(topCard).toContainText('편집 코디 1')
  await editor.getByRole('button', { name: '다음 코디', exact: true }).click()
  await expect(topCard).toContainText('편집 코디 2')
  await editor.getByRole('button', { name: '이전 코디', exact: true }).click()
  await expect(topCard).toContainText('편집 코디 1')
  await editor.getByRole('button', { name: '전체 목록', exact: true }).click()
  const list = editor.getByRole('group', { name: '배정할 코디 목록' })
  await list.getByRole('button', { name: '편집 코디 3', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '편집 코디 3 코디 상세', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '주간 코디 편집으로 돌아가기' }).click()
  await expect(topCard).toContainText('편집 코디 3')
  await days.nth(1).click()
  await expect(topCard).toContainText('편집 코디 1')
  await expect(days.nth(1)).toHaveAttribute('aria-label', /저장된 코디 없음/)
  await expect(editor.getByRole('button', { name: '화요일에 담기', exact: true })).toBeEnabled()
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
  await editor.getByRole('button', { name: '계절 전체', exact: true }).click()
  await page.getByRole('dialog', { name: '계절 선택', exact: true }).getByRole('button', { name: '겨울', exact: true }).click()
  await editor.getByRole('button', { name: '전체 목록', exact: true }).click()
  await expect(list.getByRole('button')).toHaveCount(3)
  await days.nth(0).click()
  await expect(topCard).toContainText('편집 코디 1')
  await expect(editor.getByRole('radiogroup', { name: '코디 등록 방식' })).toHaveCount(0)
  await expect(editor.getByRole('button', { name: '편집 끝내기', exact: true })).toHaveCount(0)
  await editor.getByRole('button', { name: '월요일에 담기', exact: true }).click()
  await expect(days.nth(0)).toHaveAttribute('aria-label', /설정됨/)
  await expect(stage).toContainText('배정 완료')
  expect(mockApi.plannerEntries[0]?.wornAt).toBeFalsy()
  await expect(editor.getByRole('button', { name: '코디 비우기', exact: true })).toBeEnabled()
  await editor.getByRole('button', { name: '다음 미정일', exact: true }).click()
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true')
})

test('주간 React Bits 카드 덱은 사용자가 밀었을 때만 다음 코디 미리보기로 전환한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+09:00'))
  mockApi.outfits = Array.from({ length: 4 }, (_, index) => createOutfit({
    id: `stack-look-${index}`, name: `스택 코디 ${index + 1}`, createdAt: `2026-11-${20 - index}T00:00:00Z`,
  }))
  await page.goto('/plan?view=week&date=2026-11-30')
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  const days = editor.getByRole('group', { name: '설정할 요일' }).getByRole('button')
  await days.nth(3).click()
  const stack = editor.getByRole('group', { name: '주간 코디 카드 스택' })
  const topCard = stack.locator('[data-top]')
  await expect(topCard).toContainText('스택 코디 1')
  await topCard.click()
  const detail = page.getByRole('dialog', { name: '스택 코디 1 코디 상세', exact: true })
  await expect(detail.getByRole('region', { name: '코디 구성' })).toBeVisible()
  await expect(detail.getByRole('button', { name: '코디 수정' })).toHaveCount(0)
  await detail.getByRole('button', { name: '주간 코디 편집으로 돌아가기' }).click()
  await expect(topCard).toContainText('스택 코디 1')
  await expect(days.nth(3).locator('.planner-week-day-indicator')).toHaveCount(1)
  await expect(editor.locator('.planner-week-day-indicator')).toHaveCount(1)
  await topCard.scrollIntoViewIfNeeded()
  const box = (await topCard.boundingBox())!
  await page.mouse.move(box.x + box.width * .65, box.y + box.height * .35)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .15, box.y + box.height * .35, { steps: 10 })
  await page.mouse.up()
  await expect(topCard).toContainText('스택 코디 2')
  await expect(page.getByRole('dialog', { name: '스택 코디 2 코디 상세', exact: true })).toHaveCount(0)
  await expect(editor.getByRole('contentinfo')).toContainText('스택 코디 2')
  await expect(days.nth(3)).toHaveAttribute('aria-label', /저장된 코디 없음/)
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
})


for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 주간 빈 날짜에서도 일간과 같은 코디 만들기 화면으로 직접 구성한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+09:00'))
    const date = '2026-12-04'
    mockApi.outfits = []
    await page.goto('/plan?view=week&date=2026-11-30')
    const day = page.locator(`[data-plan-date="${date}"]`).getByRole('link')
    await day.click()
    const detailUrl = page.url()
    const direct = page.getByRole('button', { name: '옷 직접 고르기', exact: true })
    await direct.click()
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    await expect(composer.locator('.outfit-styling-layout--studio')).toBeVisible()
    if (viewport.width === 390) await expect(composer.getByRole('region', { name: '옷장 빠른 선택' })).toBeVisible()
    await composer.getByRole('button', { name: '코디 만들기 닫기' }).click()
    await expect(page).toHaveURL(detailUrl)
    await direct.click()
    await composer.getByRole('button', { name: '상의·원피스 아이템 고르기' }).click()
    await composer.getByRole('button', { name: '테스트 셔츠 코디에 추가' }).click()
    await composer.getByRole('button', { name: '하의 아이템 고르기' }).click()
    await composer.getByRole('button', { name: '테스트 바지 코디에 추가' }).click()
    await page.screenshot({ path: testInfo.outputPath(`weekly-composer-${viewport.width}.png`), animations: 'disabled' })
    await composer.getByRole('button', { name: '플래너에 추가하기', exact: true }).click()
    await page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' }).getByRole('button', { name: '나중에' }).click()
    await expect(page).toHaveURL(detailUrl)
    await expect(page.getByRole('button', { name: '코디 수정', exact: true })).toBeVisible()
    expect(mockApi.plannerEntries[0]).toMatchObject({ date, wornAt: null })
    await page.getByRole('button', { name: '플래너로 돌아가기' }).click()
    await expect(page.getByRole('radio', { name: '주간' })).toHaveAttribute('aria-checked', 'true')
    await expect(day).toBeVisible()
  })
}
