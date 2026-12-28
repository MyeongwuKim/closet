import { createOutfit, expect, test } from './support/fixture'

test.use({ timezoneId: 'Asia/Seoul' })

for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 월간 날짜 상세에서 코디북의 코디를 검색해 배정한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.clock.setFixedTime(new Date('2026-11-06T12:00:00+09:00'))
    const date = '2026-10-28'
    const monthUrl = '/plan?view=month&month=2026-10'
    const work = createOutfit({ name: '출근 코디' })
    mockApi.outfits = [work, createOutfit({ id: 'outfit-2', name: '주말 코디' })]

    await page.goto(monthUrl)
    const emptyDay = page.getByRole('link', { name: `${date}, 저장된 코디 없음`, exact: true })
    await expect(emptyDay).toBeVisible()
    const getBodyOverflow = () => page.locator('body').evaluate((body) => body.style.overflow)
    const initialOverflow = await getBodyOverflow()
    await emptyDay.click()
    const detail = page.getByRole('dialog', { name: '코디를 설정해주세요 상세' })
    const emptyState = detail.getByRole('region', { name: '아직 코디가 비어 있어요' })
    await expect(emptyState).toBeVisible()
    const choose = emptyState.getByRole('button', { name: '코디북에서 고르기', exact: true })
    await expect(choose).toBeInViewport({ ratio: 1 })
    await expect(emptyState.getByRole('button', { name: '옷 직접 고르기', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(detail.getByRole('button', { name: '코디북에서 고르기', exact: true })).toHaveCount(1)
    const detailUrl = page.url()
    await emptyState.getByRole('button', { name: '옷 직접 고르기', exact: true }).click()
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    await expect(composer.locator('.outfit-styling-layout--studio')).toBeVisible()
    await composer.getByRole('button', { name: '코디 만들기 닫기' }).click()
    await expect(page).toHaveURL(detailUrl)
    await expect(detail).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('month-date-detail.png'), animations: 'disabled' })

    const picker = page.getByRole('dialog', { name: '코디 고르기' })
    await choose.click()
    await expect(picker.getByRole('heading', { name: '10월 28일에 넣을 코디' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(picker).toHaveCount(0)
    await expect(detail).toBeVisible()
    await expect(page).toHaveURL(detailUrl)
    await expect.poll(getBodyOverflow).toBe('hidden')
    expect(mockApi.plannerEntries).toHaveLength(0)

    await choose.click()
    await picker.getByRole('button', { name: '코디 검색', exact: true }).click()
    await picker.getByRole('searchbox', { name: '코디 검색어' }).fill('출근')
    await expect(picker.getByRole('button', { name: /주말 코디/ })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('month-outfit-picker.png'), animations: 'disabled' })
    await picker.getByRole('button', { name: /출근 코디/ }).click()
    await picker.getByRole('button', { name: /에 담기|착용 기록 저장/ }).click()
    await expect(picker).toHaveCount(0)
    const assignedDetail = page.getByRole('dialog', { name: '출근 코디 상세' })
    await expect(assignedDetail.getByRole('heading', { name: '출근 코디', exact: true })).toBeVisible()
    await expect(page).toHaveURL(detailUrl)
    expect(mockApi.plannerEntries.map((entry) => entry.date)).toEqual([date])
    expect(mockApi.plannerEntries[0].outfit?.plannerOnly).toBe(true)

    await assignedDetail.getByRole('button', { name: '플래너로 돌아가기' }).click()
    await expect(page).toHaveURL(monthUrl)
    await expect(page.getByRole('link', { name: `${date}, 출근 코디`, exact: true })).toBeVisible()
    const day = page.getByRole('link', { name: `${date}, 출근 코디`, exact: true })
    const caption = day.locator('.plan-month-calendar-caption')
    await expect(caption).toBeVisible()
    await expect(caption).toHaveText('출근 코디')
    await expect(day.getByLabel('2개 아이템', { exact: true })).toHaveText('2개')
    expect(await caption.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(12)
    await expect.poll(getBodyOverflow).toBe(initialOverflow)
  })
}

test('작은 화면에서 배정 달력의 주 수와 코디 이름이 바뀌어도 버튼 위치가 유지된다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.clock.setFixedTime(new Date('2026-11-23T12:00:00+09:00'))
  const previous = createOutfit({ id: 'previous', name: '가을날 입었던 편안한 퇴근 후 데이트 코디와 미니멀한 출근룩' })
  mockApi.plannerEntries = [{
    date: '2026-11-24', title: previous.name, occasion: null, temperatureC: null, weatherSummary: null,
    outfit: { ...previous, plannerOnly: true },
  }]
  await page.goto('/lookbook')
  await page.getByRole('button', { name: '기본 코디 코디 상세 보기' }).click()
  await page.getByRole('button', { name: '플래너에 담기', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '플래너에 담기', exact: true })
  const confirm = dialog.getByRole('button', { name: '이 날짜에 담기' })
  await expect(confirm).toBeEnabled()
  await expect(dialog).toHaveCSS('opacity', '1')
  const bounds = await confirm.boundingBox()
  await dialog.getByRole('button', { name: '2026-11-24, 코디 있음' }).click()
  await expect(dialog.getByRole('status')).toContainText(previous.name)
  expect(await confirm.boundingBox()).toEqual(bounds)
  await dialog.getByRole('button', { name: '다음 달' }).click()
  await expect(dialog.getByRole('button', { name: '2026-12-01, 비어 있음' })).toBeEnabled()
  expect(await confirm.boundingBox()).toEqual(bounds)
  expect(await dialog.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
  await expect(confirm).toBeInViewport({ ratio: 1 })
})
