import { expect, test } from './support/fixture'

test.use({ timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce' })

test('다른 주로 이동한 뒤 새로고침·뒤로 가기·날짜 상세 복귀에서 해당 주를 유지한다', async ({ page, mockApi }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T03:00:00Z'))
  await page.goto('/plan?view=today&date=2027-02-09')
  await page.getByRole('radio', { name: '주간' }).click()
  const firstDay = page.locator('[data-plan-date]').first()
  await expect(firstDay).toHaveAttribute('data-plan-date', '2027-02-08')
  await page.getByRole('button', { name: '다음 주', exact: true }).click()
  await expect(page).toHaveURL('/plan?view=week&date=2027-02-15')
  await page.reload()
  await expect(firstDay).toHaveAttribute('data-plan-date', '2027-02-15')
  await page.goBack()
  await expect(firstDay).toHaveAttribute('data-plan-date', '2027-02-08')
  await firstDay.getByRole('link').click()
  await page.getByRole('button', { name: '플래너로 돌아가기' }).click()
  await expect(page).toHaveURL('/plan?view=week&date=2027-02-08')
  await expect(firstDay).toHaveAttribute('data-plan-date', '2027-02-08')
  expect(mockApi.operations).toContain('PlannerWeek')
})

test('실제 달력에 없는 날짜는 한국의 오늘과 이번 달로 복구한다', async ({ page, mockApi }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T15:30:00Z'))
  const day = page.getByRole('region', { name: '날짜별 착장 갤러리' }).locator('[data-position="center"]')
  for (const date of ['2026-13-45', '2026-02-29']) {
    await page.goto(`/plan?view=today&date=${date}`)
    await expect(day).toHaveAttribute('data-date', '2027-01-01')
  }
  await page.goto('/plan?view=month&month=2026-13')
  await expect(page.locator('.plan-period-header h2')).toHaveAttribute('aria-label', '2027년 1월')
  await page.goto('/plan/2026-02-30')
  await expect(page).toHaveURL('/plan')
  await expect(day).toHaveAttribute('data-date', '2027-01-01')
  await page.goto('/plan?view=week&date=2026-00-12')
  await expect(page.locator('[data-plan-date]').first()).toHaveAttribute('data-plan-date', '2026-12-28')
  expect(mockApi.unexpectedRequests).toEqual([])
})
