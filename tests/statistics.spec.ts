import { readFileSync } from 'node:fs'
import { test, expect } from './support/fixture'

const statistics = {
  totalItems: 2, totalOutfits: 1, wearRecordCount: 3,
  unwornCount: 1, unwornOutfitCount: 0, throughDate: '2026-11-13',
  categories: [{ key: 'top', label: '상의', count: 2, color: null }],
  colors: [{ key: 'navy', label: '네이비', count: 2, color: '#24364a' }],
  wornStyles: [{ key: 'casual', label: '캐주얼', count: 3, color: null }],
  mostWorn: [{ id: 'item-1', name: '테스트 셔츠', wearCount: 3, imageUrl: null }],
  mostWornOutfits: [{ id: 'outfit-1', name: '기본 코디', wearCount: 3, imageUrl: null, itemImageUrls: [] }],
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 통계 응답의 수치·착용 순위를 표시하고 코디 상세를 연다`, async ({ page, mockApi }, testInfo) => {
    void mockApi
    await page.setViewportSize(viewport)
    await page.route('**/graphql', async (route) => {
      if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
      await route.fulfill({ json: { data: { wardrobeStatistics: statistics } } })
    })

    await page.goto('/settings/statistics')
    await expect(page.getByText('전체 기록 · 2026.11.13 기준')).toBeVisible()
    for (const [label, count] of [['보유한 옷', '2개'], ['저장한 코디', '1개'], ['착용 기록', '3회']]) {
      const metric = page.locator('p').filter({ hasText: new RegExp(`^${label}$`) }).locator('..')
      await expect(metric.locator('.statistics-count-value')).toHaveText(count.slice(0, -1))
      await expect(metric).toContainText(count)
    }
    await expect(page.getByRole('tabpanel', { name: '옷장 구성' })).toContainText('네이비')
    await expect(page.getByText('상의 100%')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('statistics-overview.png'), animations: 'disabled' })
    await page.getByRole('tab', { name: '착용 기록', exact: true }).click()
    await expect(page.getByRole('region', { name: '옷장 활용도' }).locator('.statistics-count-value')).toHaveText('50')
    await expect(page.getByRole('region', { name: '옷장 활용도' })).toContainText('2개 중 1개 착용 기록')
    await expect(page.getByRole('link', { name: /테스트 셔츠/ })).toContainText('3회')
    await page.screenshot({ path: testInfo.outputPath('statistics-wear.png'), animations: 'disabled' })
    await page.getByRole('tab', { name: '코디', exact: true }).click()
    await page.getByRole('button', { name: /기본 코디/ }).click()
    await expect(page.getByRole('dialog', { name: '기본 코디 코디 상세' })).toBeVisible()
    await page.getByRole('button', { name: '통계로 돌아가기', exact: true }).click()
    await expect(page.getByRole('tab', { name: '착용 기록', exact: true })).toHaveAttribute('aria-selected', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('통계 조회 오류는 빈 통계와 구분하고 다시 시도하면 서버 응답을 표시한다', async ({ page, mockApi }) => {
  void mockApi
  let fail = true
  await page.route('**/graphql', async (route) => {
    if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
    await route.fulfill({ json: fail
      ? { data: null, errors: [{ message: '테스트 통계 오류', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }
      : { data: { wardrobeStatistics: statistics } } })
  })
  await page.goto('/settings/statistics')
  await expect(page.getByRole('alert')).toContainText('통계를 불러오지 못했어요.')
  await expect(page.getByText('아직 옷장에 옷이 없어요', { exact: true })).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: '다시 시도', exact: true }).click()
  await expect(page.getByRole('tabpanel', { name: '옷장 구성' })).toContainText('네이비')
})

test('옷장과 착용 기록이 비어 있으면 두 통계 탭에 빈 상태를 표시한다', async ({ page, mockApi }) => {
  void mockApi
  await page.route('**/graphql', async (route) => {
    if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
    await route.fulfill({ json: { data: { wardrobeStatistics: {
      ...statistics, totalItems: 0, totalOutfits: 0, wearRecordCount: 0,
      unwornCount: 0, categories: [], colors: [], wornStyles: [], mostWorn: [], mostWornOutfits: [],
    } } } })
  })
  await page.goto('/settings/statistics')
  await expect(page.getByText('아직 옷장에 옷이 없어요', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: '착용 기록', exact: true }).click()
  await expect(page.getByText('플래너에 착용 기록을 남기면 순위가 생겨요.', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: '코디', exact: true }).click()
  await expect(page.getByText('코디북에 코디를 저장하고 플래너에 기록하면 순위가 생겨요.', { exact: true })).toBeVisible()
})

test('응답을 기다릴 때 요약과 막대 자리를 표시하고 수치가 도착하면 실제 통계를 연다', async ({ page, mockApi }, testInfo) => {
  void mockApi
  await page.setViewportSize({ width: 390, height: 844 })
  let release = () => {}
  const response = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/graphql', async (route) => {
    if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
    await response
    await route.fulfill({ json: { data: { wardrobeStatistics: statistics } } })
  })
  try {
    await page.goto('/settings/statistics')
    await expect(page.getByRole('status')).toHaveText('옷장 통계를 불러오는 중')
    await expect(page.locator('.statistics-loading-bars')).toHaveCount(2)
    await expect(page.locator('.statistics-loading-bars').first()).toBeVisible()
    await expect(page.getByRole('tab')).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('statistics-loading.png'), animations: 'disabled' })
    release()
    await expect(page.getByRole('tabpanel', { name: '옷장 구성' })).toContainText('네이비')
    await expect(page.locator('.statistics-loading-bars')).toHaveCount(0)
  } finally {
    release()
  }
})

/** 통계 비중, 팔레트의 기타 묶음과 사진 순위는 같은 응답으로 확인한다. */
test('컬렉션 리포트는 전체 비중을 보존하고 긴 색상 목록을 펼친다', async ({ page, mockApi }, testInfo) => {
  void mockApi
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const bucket = (key: string, label: string, count: number, color: string | null = null) => ({ key, label, count, color })
  const shirt = `data:image/png;base64,${readFileSync('tests/support/mock-shirt.png').toString('base64')}`
  const report = {
    ...statistics, totalItems: 20, totalOutfits: 6, wearRecordCount: 18, unwornCount: 7, unwornOutfitCount: 3,
    categories: [bucket('top', '상의', 8), bucket('bottom', '하의', 5), bucket('outer', '아우터', 4), bucket('shoes', '신발', 2), bucket('accessory', '잡화', 1)],
    colors: [bucket('navy', '네이비', 6, '#24364a'), bucket('black', '블랙', 4, '#353434'), bucket('beige', '베이지', 4, '#c3af96'), bucket('gray', '그레이', 3, '#97928f'), bucket('ivory', '아이보리', 2, '#e8dfd3'), bucket('orange', '오렌지', 1, '#d99380')],
    wornStyles: [bucket('casual', '캐주얼', 10), bucket('minimal', '미니멀', 5), bucket('classic', '클래식', 3)],
    mostWorn: ['네이비 셔츠', '블랙 슬랙스', '베이지 니트', '화이트 스니커즈', '그레이 재킷'].map((name, i) => ({
      id: `rank-item-${i}`, name, wearCount: [8, 6, 5, 3, 2][i], imageUrl: i === 0 ? shirt : null,
    })),
  }
  await page.route('**/graphql', async route => {
    if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
    await route.fulfill({ json: { data: { wardrobeStatistics: report } } })
  })
  await page.goto('/settings/statistics')
  const overview = page.getByRole('tabpanel', { name: '옷장 구성' })
  await expect(overview.getByText('상의 40%')).toBeVisible()
  await expect(overview.locator('.statistics-share-strip').first().locator('span')).toHaveCount(5)
  const palette = overview.locator('.statistics-share-strip--palette')
  await expect(palette.locator('span')).toHaveCount(6)
  await expect(overview.getByText('기타 1가지')).toBeVisible()
  await expect(overview.getByText('오렌지', { exact: true })).toHaveCount(0)
  await expect(page.locator('.statistics-summary .statistics-count-value').first()).toHaveText('20')
  await page.screenshot({ path: testInfo.outputPath('report-overview.png'), animations: 'disabled' })
  const expand = overview.getByRole('button', { name: '모든 색상 보기 (6개)' })
  await expand.click()
  await expect(overview.getByText('오렌지', { exact: true })).toBeVisible()
  await expect(overview.getByText('기타 1가지')).toHaveCount(0)
  await overview.getByRole('button', { name: '색상 접기' }).click()
  await expect(overview.getByText('기타 1가지')).toBeVisible()

  await page.getByRole('tab', { name: '착용 기록', exact: true }).click()
  const usage = page.getByRole('region', { name: '옷장 활용도' })
  await expect(usage.locator('.statistics-count-value')).toHaveText('65')
  await expect(usage).toContainText('20개 중 13개 착용 기록')
  await expect(usage).toContainText('3 / 6개')
  const ranking = page.getByRole('list', { name: '착용 순위' })
  await expect(ranking.getByRole('link')).toHaveCount(5)
  await expect(ranking.getByRole('link').first()).toHaveAccessibleName('1위 네이비 셔츠, 8회 상세 보기')
  await page.screenshot({ path: testInfo.outputPath('report-wear.png'), animations: 'disabled' })
  await page.getByRole('heading', { name: '자주 입은 스타일' }).scrollIntoViewIfNeeded()
  await expect(page.locator('.statistics-style-list')).toContainText('캐주얼10회56%')
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.getByRole('region', { name: '옷장 통계 상세' }).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.getByRole('tab', { name: '옷장 구성', exact: true }).click()
  expect(await page.getByRole('region', { name: '옷장 통계 상세' }).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1440, height: 900 })
  const summaryBox = (await page.locator('.statistics-summary').boundingBox())!
  const reportBox = (await overview.locator('.statistics-overview').boundingBox())!
  expect(Math.abs(summaryBox.x - reportBox.x)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: testInfo.outputPath('report-desktop-overview.png'), animations: 'disabled' })
  await page.getByRole('tab', { name: '착용 기록', exact: true }).click()
  await expect(usage.locator('.statistics-count-value')).toHaveText('65')
  await page.screenshot({ path: testInfo.outputPath('report-desktop-wear.png'), animations: 'disabled' })
})
