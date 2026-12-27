import { expect, test, createOutfit } from './support/fixture'

for (const [path, operation, label, title, action] of [
  ['/closet', 'WardrobePage', '옷장', '옷장이 비어 있어요', '첫 옷 사진 추가'],
  ['/lookbook', 'OutfitPage', '코디북', '아직 저장한 코디가 없어요', '첫 코디 만들기'],
]) {
  test(`${label}의 조회 중·실패·빈 목록을 구분하고 재시도한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    mockApi.wardrobeItems = []
    mockApi.outfits = []
    let fail = true
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route('**/graphql', async route => {
      if (!fail || !route.request().postDataJSON().query.includes(`query ${operation}(`)) return route.fallback()
      await gate
      await route.fulfill({ json: { data: null, errors: [{ message: '목록 조회 실패' }] } })
    })
    try {
      await page.goto(path)
      await expect(page.getByRole('status', { name: `${label}을 불러오는 중` })).toBeVisible()
    } finally {
      release()
    }
    const alert = page.getByRole('alert').filter({ hasText: '불러오지 못했어요' })
    await expect(alert).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`${operation}-error.png`), animations: 'disabled' })
    fail = false
    await alert.getByRole('button', { name: '다시 시도' }).click()
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByRole('button', { name: action, exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`${operation}-empty.png`), animations: 'disabled' })
  })
}

test('코디북 빈 검색 결과에서 정렬과 보기 방식을 유지하며 검색을 해제한다', async ({ page, mockApi }) => {
  mockApi.outfits = [createOutfit()]
  await page.goto('/lookbook?sort=oldest&view=items')
  await page.getByRole('button', { name: '코디 검색', exact: true }).click()
  await page.getByRole('searchbox', { name: '코디 검색어' }).fill('없는 코디')
  await page.getByRole('button', { name: '검색·필터 초기화' }).click()
  await expect(page.getByRole('button', { name: '기본 코디 코디 상세 보기' })).toBeVisible()
  await expect(page).toHaveURL('/lookbook?sort=oldest&view=items')
})
