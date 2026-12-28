import { test, expect, createOutfit } from './support/fixture'

test('주간 빈 날짜에서 코디북을 바로 열고 월간에서도 배정 표시를 확인한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-02T03:00:00Z'))
  const date = '2026-12-10'
  mockApi.plannerEntries = []
  mockApi.outfits = [createOutfit({ name: '출근 코디' })]
  await page.goto('/plan?view=week&date=2026-12-07')
  const add = page.getByRole('button', { name: `${date} 코디북에서 고르기` })
  await expect(add).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('week-add.png'), animations: 'disabled' })
  await add.click()
  const picker = page.getByRole('dialog', { name: '코디 고르기' })
  await expect(picker.getByRole('heading', { name: '12월 10일에 넣을 코디' })).toBeVisible()
  await picker.getByRole('button', { name: /출근 코디/ }).click()
  const close = picker.getByRole('button', { name: '코디 고르기 닫기' })
  const save = picker.getByRole('button', { name: /에 담기/ })
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(save).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await save.click()
  await expect(picker).toHaveCount(0)
  expect(mockApi.plannerEntries.map(entry => entry.date)).toEqual([date])
  await expect(page.locator(`[data-plan-date="${date}"]`)).toContainText('출근 코디')
  await page.getByRole('radio', { name: '월간' }).click()
  const assigned = page.getByRole('link', { name: `${date}, 출근 코디` })
  await expect(assigned.getByRole('img', { name: '코디 배정' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('month-assigned.png'), animations: 'disabled' })
})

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

  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  const days = editor.getByRole('group', { name: '설정할 요일' }).getByRole('button')
  const firstDay = days.first()
  const save = editor.getByRole('button', { name: '변경사항 저장' })
  await expect(save).toBeDisabled()
  await editor.getByRole('button', { name: '주간 테스트 코디 담기', exact: true }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 저장 대기/)
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true')
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
  await save.click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  expect(mockApi.operations.filter(operation => operation === 'SetPlannerEntry')).toHaveLength(1)

  await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
  await page.reload()
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  await firstDay.click()
  const current = editor.getByRole('region', { name: '선택 날짜 착장' })
  await expect(current).toContainText('주간 테스트 코디')
  await expect(editor.getByRole('button', { name: '코디 검색', exact: true })).toBeVisible()
  await expect(editor.getByRole('button', { name: '코디북 필터', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('weekly-outfit-actions.png'), animations: 'disabled' })
  await current.getByRole('button', { name: '코디 비우기', exact: true }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /비우기 저장 대기/)
  expect(mockApi.operations).not.toContain('ClearPlannerEntry')
  await editor.getByRole('button', { name: '되돌리기' }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /주간 테스트 코디, 설정됨/)
  await expect(save).toBeDisabled()
  await current.getByRole('button', { name: '코디 비우기', exact: true }).click()
  await save.click()
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
  expect(mockApi.operations.filter(operation => operation === 'ClearPlannerEntry')).toHaveLength(1)
  await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
  await page.reload()
  await page.getByRole('button', { name: '일주일 코디 설정' }).click()
  await expect(firstDay).toHaveAttribute('aria-label', /저장된 코디 없음/)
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
  await editor.getByRole('group', { name: '설정할 요일' }).getByRole('button').first().click()
  await expect(editor.getByText('날짜 상세에서 착용을 취소하면 편집할 수 있어요.')).toBeVisible()
  await expect(editor.locator('.planner-week-outfit-pick').first()).toBeDisabled()
  await expect(editor.getByRole('button', { name: '코디 비우기', exact: true })).toHaveCount(0)
  expect(mockApi.operations).not.toContain('ClearPlannerEntry')
  expect(mockApi.operations).not.toContain('MovePlannerEntry')
  expect(mockApi.plannerEntries).toEqual([wornEntry])
})

test('주간 편집에서 구성을 확인한 뒤 여러 날짜에 예정만 한 번에 배정한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+09:00'))
  mockApi.outfits = Array.from({ length: 12 }, (_, index) => createOutfit({
    id: `quick-week-${index}`, name: `편집 코디 ${index + 1}`, seasons: index % 2 === 0 ? ['winter'] : ['spring'],
    createdAt: `2026-11-${20 - index}T00:00:00Z`,
  }))
  mockApi.plannerEntries = [{ date: '2026-12-03', title: '기존 목요일', wornAt: null, occasion: null,
    weatherSummary: null, temperatureC: null, outfit: { ...mockApi.outfits[2], plannerOnly: true } }]
  await page.goto('/plan?view=week&date=2026-11-30')
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  const days = editor.getByRole('group', { name: '설정할 요일' }).getByRole('button')
  const grid = editor.getByRole('group', { name: '배정할 코디 목록' })
  await expect(grid).toBeVisible()
  const bounds = await grid.boundingBox()
  await days.nth(3).click()
  await expect(editor.getByRole('region', { name: '선택 날짜 착장' })).toContainText('기존 목요일')
  await days.nth(1).click()
  expect(await grid.boundingBox()).toEqual(bounds)
  await expect(grid.locator('.planner-week-outfit-tile')).toHaveCount(12)
  const info = grid.getByRole('button', { name: '편집 코디 1 구성 보기', exact: true })
  await info.click()
  const composition = page.getByRole('dialog', { name: '편집 코디 1', exact: true })
  await expect(composition.getByRole('region', { name: '코디 구성' }).getByRole('listitem')).toHaveCount(2)
  await composition.getByRole('button', { name: '코디 구성 닫기' }).click()
  await expect(info).toBeFocused()
  await expect(days.nth(1)).toHaveAttribute('aria-label', /저장된 코디 없음/)
  await info.click()
  await composition.getByRole('button', { name: '화요일에 담기', exact: true }).click()
  await expect(days.nth(2)).toHaveAttribute('aria-pressed', 'true')
  await grid.getByRole('button', { name: '편집 코디 2 담기', exact: true }).click()
  await expect(days.nth(4)).toHaveAttribute('aria-pressed', 'true')
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
  await expect(editor.getByRole('contentinfo')).toContainText('2일 변경 대기')
  await page.screenshot({ path: testInfo.outputPath('weekly-draft.png'), animations: 'disabled' })
  await editor.getByRole('button', { name: '계절 전체', exact: true }).click()
  await page.getByRole('dialog', { name: '계절 선택', exact: true }).getByRole('button', { name: '겨울', exact: true }).click()
  await expect(grid.locator('.planner-week-outfit-tile')).toHaveCount(6)
  await editor.getByRole('button', { name: '계절 겨울', exact: true }).click()
  await page.getByRole('dialog', { name: '계절 선택', exact: true }).getByRole('button', { name: '전체', exact: true }).click()
  const header = editor.locator('[data-planner-week-date-header]')
  const scroller = editor.locator('[data-planner-picker-scroll]')
  const headerBounds = await header.boundingBox()
  await scroller.evaluate(element => element.scrollTo({ top: 320, behavior: 'instant' }))
  const scrollTop = await scroller.evaluate(element => element.scrollTop)
  expect(scrollTop).toBeGreaterThan(0)
  await days.nth(1).click()
  expect(await header.boundingBox()).toEqual(headerBounds)
  expect(await scroller.evaluate(element => element.scrollTop)).toBe(scrollTop)
  await editor.getByRole('button', { name: '변경사항 저장' }).click()
  await expect(days.nth(1)).toHaveAttribute('aria-label', /편집 코디 1, 설정됨/)
  await expect(days.nth(2)).toHaveAttribute('aria-label', /편집 코디 2, 설정됨/)
  expect(mockApi.operations.filter(operation => operation === 'SetPlannerEntry')).toHaveLength(2)
  expect(mockApi.plannerEntries.every(entry => !entry.wornAt)).toBe(true)
})

test('주간 편집의 일부 배정이 실패하면 실패한 날짜만 다시 저장한다', async ({ page, mockApi }) => {
  await page.goto('/plan?view=week')
  const attempted: string[] = []
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('mutation SetPlannerEntry')) {
      attempted.push(variables.input.date)
      if (attempted.length === 2) {
        await route.fulfill({ json: { errors: [{ message: '저장 요청 실패' }] } })
        return
      }
    }
    await route.fallback()
  })
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  const pick = editor.getByRole('group', { name: '배정할 코디 목록' }).locator('.planner-week-outfit-pick').first()
  const save = editor.getByRole('button', { name: '변경사항 저장' })
  await pick.click()
  await pick.click()
  await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
  const discard = page.getByRole('alertdialog', { name: '저장하지 않고 나갈까요?' })
  await discard.getByRole('button', { name: '계속 편집' }).click()
  expect(attempted).toEqual([])
  await save.click()
  await expect(editor.getByRole('contentinfo')).toContainText('1일 변경 대기')
  expect(mockApi.plannerEntries).toHaveLength(1)
  await save.click()
  await expect(editor.getByRole('contentinfo')).toContainText('저장할 변경 없음')
  expect(mockApi.plannerEntries).toHaveLength(2)
  expect(attempted).toHaveLength(3)
  expect(attempted[2]).toBe(attempted[1])
})

test('주간 편집 중 브라우저 뒤로가기를 누르면 저장 대기 변경의 폐기를 확인한다', async ({ page, mockApi }) => {
  await page.goto('/plan?view=today')
  await page.getByRole('radio', { name: '주간', exact: true }).click()
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  await editor.locator('.planner-week-outfit-pick').first().click()
  await page.evaluate(() => history.back())
  const discard = page.getByRole('alertdialog', { name: '저장하지 않고 나갈까요?' })
  await discard.getByRole('button', { name: '계속 편집' }).click()
  await expect(editor.getByRole('contentinfo')).toContainText('1일 변경 대기')
  await page.evaluate(() => history.back())
  await discard.getByRole('button', { name: '저장 없이 나가기' }).click()
  await expect(editor).toBeHidden()
  await expect(page.getByRole('radio', { name: '일간', exact: true })).toHaveAttribute('aria-checked', 'true')
  expect(mockApi.operations).not.toContain('SetPlannerEntry')
})

test('주간 편집에서 로그인 세션이 바뀌면 이전 세션의 비우기 초안을 전송하지 않는다', async ({ page, mockApi }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+09:00'))
  const outfit = createOutfit({ id: '507f1f77bcf86cd799439013', name: '저장된 코디' })
  mockApi.plannerEntries = [{ date: '2026-11-30', title: outfit.name, wornAt: null, occasion: null,
    weatherSummary: null, temperatureC: null, outfit: { ...outfit, plannerOnly: true } }]
  await page.goto('/plan?view=week&date=2026-11-30')
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
  await editor.getByRole('group', { name: '설정할 요일' }).getByRole('button').first().click()
  await editor.getByRole('button', { name: '코디 비우기', exact: true }).click()
  await page.evaluate(() => localStorage.setItem('closet-test-access-token', 'e2e-other-session'))
  await editor.getByRole('button', { name: '변경사항 저장' }).click()
  await expect(page.getByText('로그인 정보가 바뀌었어요. 편집 화면을 다시 열어 주세요.')).toBeVisible()
  expect(mockApi.operations).not.toContain('ClearPlannerEntry')
  expect(mockApi.plannerEntries).toHaveLength(1)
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
    await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
    await page.getByRole('button', { name: '테스트 셔츠 코디에 추가' }).click()
    await composer.getByRole('button', { name: '하의 아이템 고르기' }).click()
    await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
    await page.getByRole('button', { name: '테스트 바지 코디에 추가' }).click()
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
