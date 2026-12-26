import { expect, test } from './support/fixture'

for (const width of [390, 1440]) {
  test(`${width}px: 코디 만들기의 뒤로 가기와 닫기 모두 조합 폐기를 확인한다`, async ({ page, mockApi }) => {
    mockApi.outfits = []
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/lookbook')
    const open = page.getByRole('button', { name: '새 코디 만들기', exact: true })
    const leave = page.getByRole('alertdialog', { name: '코디 만들기를 닫을까요?' })
    const close = page.getByRole('button', { name: '코디 만들기 닫기', exact: true })
    await open.click()
    await close.click()
    await expect(open).toBeVisible()
    await open.click()
    await page.getByRole('button', { name: /테스트 셔츠 (빠르게 담기|코디에 추가)/ }).click()
    await expect(page).toHaveURL(/items=item-1/)
    await page.goBack()
    await expect(leave).toBeVisible()
    await expect(leave.getByRole('button', { name: '확인창 닫기' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(leave.getByRole('button', { name: '닫기', exact: true })).toBeFocused()
    await leave.getByRole('button', { name: '취소', exact: true }).click()
    await expect(page.getByText('선택한 아이템 1개', { exact: true })).toBeVisible()
    await expect(page).toHaveURL(/items=item-1/)
    await close.click()
    await expect(leave).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(leave).toHaveCount(0)
    await page.goBack()
    await leave.getByRole('button', { name: '닫기', exact: true }).click()
    await expect(page).toHaveURL('/lookbook')
    await expect(open).toBeVisible()
    expect(mockApi.operations).not.toContain('CreateOutfit')
  })
}

test('날짜에 이미 저장한 코디는 코디북 복사 안내에서 뒤로 가도 폐기를 묻지 않는다', async ({ page, mockApi }) => {
  mockApi.outfits = []
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-11-23T12:00:00+09:00'))
  const backPath = '/plan?view=today&date=2026-11-25'
  await page.goto(backPath)
  await page.getByRole('link', { name: '내 옷으로 코디 만들기' }).click()
  await page.getByRole('button', { name: '테스트 셔츠 빠르게 담기' }).click()
  await page.getByRole('button', { name: '테스트 바지 빠르게 담기' }).click()
  await page.getByRole('button', { name: '플래너에 추가하기', exact: true }).click()
  await expect(page.getByRole('alertdialog', { name: '코디북에도 추가할까요?' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(backPath)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(mockApi.plannerEntries[0]?.date).toBe('2026-11-25')
  expect(mockApi.outfits).toHaveLength(0)
})
