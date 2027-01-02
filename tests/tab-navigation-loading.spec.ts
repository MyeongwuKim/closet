import { expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 탭을 누르면 화면 모듈과 옷장 목록보다 먼저 새 경로와 스켈레톤을 표시한다`, async ({ page, mockApi }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    let releaseModule!: () => void
    let releaseItems!: () => void
    const moduleGate = new Promise<void>((resolve) => { releaseModule = resolve })
    const itemsGate = new Promise<void>((resolve) => { releaseItems = resolve })
    await page.route('**/src/features/closet/pages/ClosetPage.tsx*', async (route) => {
      await moduleGate
      await route.continue()
    })
    await page.route('**/graphql', async (route) => {
      const { query } = route.request().postDataJSON()
      if (query.includes('query WardrobePage(')) await itemsGate
      await route.fallback()
    })
    try {
      await page.goto('/plan')
      await expect(page.getByRole('radiogroup', { name: '플래너 보기 방식' })).toBeVisible()
      const nav = page.getByRole('navigation', { name: viewport.width < 768 ? '모바일 주요 메뉴' : '주요 메뉴', exact: true })
      const action = page.locator('.mobile-recommendation-slot button')
      const original = viewport.width < 768 ? await action.boundingBox() : null
      const committed = await nav.getByRole('link', { name: '옷장' }).evaluate((link) => {
        (link as HTMLAnchorElement).click()
        return {
          path: window.location.pathname,
          selected: link.getAttribute('aria-current'),
          skeleton: Boolean(document.querySelector('[aria-label="옷장 화면 로딩 중"]')),
        }
      })
      expect(committed).toEqual({ path: '/closet', selected: 'page', skeleton: true })
      await expect(page).toHaveURL(/\/closet$/)
      await expect(nav.getByRole('link', { name: '옷장' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByLabel('옷장 화면 로딩 중', { exact: true })).toBeVisible({ timeout: 1500 })
      await expect(page.getByRole('radiogroup', { name: '플래너 보기 방식' })).toHaveCount(0)
      if (viewport.width < 768) {
        await expect(action).toBeDisabled()
        expect(await action.boundingBox()).toEqual(original)
      }
      releaseModule()
      await expect(page.getByLabel('옷장 화면 로딩 중', { exact: true })).toHaveCount(0)
      await expect(page.getByRole('status', { name: '옷장을 불러오는 중' })).toBeVisible()
      if (viewport.width < 768) {
        await expect(action).toBeEnabled()
        expect(await action.boundingBox()).toEqual(original)
      }
      releaseItems()
      await expect(page.getByRole('button', { name: `${mockApi.wardrobeItems[0].name} 옷 상세 보기` })).toBeVisible()
    } finally {
      releaseModule()
      releaseItems()
    }
  })
}


test('일간에서 월간을 누르면 월간 데이터 요청이 끝나기 전에 선택 표시와 기간 스켈레톤이 커밋된다', async ({ page, mockApi }) => {
  mockApi.plannerEntries = []
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-02T03:00:00Z'))
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('query PlannerEntries') && variables?.from === '2026-11-30' && variables?.to === '2027-01-03') await gate
    await route.fallback()
  })
  try {
    await page.goto('/plan?view=today')
    await expect(page.getByRole('radio', { name: '일간' })).toBeVisible()
    const committed = await page.getByRole('radio', { name: '월간' }).evaluate((button) => {
      (button as HTMLButtonElement).click()
      return {
        view: new URLSearchParams(window.location.search).get('view'),
        selected: button.getAttribute('aria-checked'),
        skeleton: Boolean(document.querySelector('[aria-label="월간 플래너를 불러오는 중"]')),
      }
    })
    expect(committed).toEqual({ view: 'month', selected: 'true', skeleton: true })
    await expect(page.getByRole('status', { name: '월간 플래너를 불러오는 중' })).toBeVisible()
    release()
    await expect(page.getByRole('status', { name: '월간 플래너를 불러오는 중' })).toHaveCount(0)
  } finally {
    release()
  }
})

test('첫 탭 모듈의 메인 스레드 작업 중에도 선택 표시의 이동은 경과 시간에 맞춰 끝난다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  mockApi.plannerEntries = []
  let releaseModule!: () => void
  const moduleGate = new Promise<void>((resolve) => { releaseModule = resolve })
  await page.route('**/src/features/settings/pages/SettingsPage.tsx*', async (route) => {
    await moduleGate
    await route.continue()
  })
  try {
    await page.goto('/plan')
    await expect(page.getByRole('radiogroup', { name: '플래너 보기 방식' })).toBeVisible()
    const nav = page.getByRole('navigation', { name: '모바일 주요 메뉴' })
    const indicatorCenter = () => nav.evaluate((node) => {
      const indicator = node.querySelector('[data-tab-indicator]') ?? node.querySelector('.rb-pill-ink')?.previousElementSibling
      const active = node.querySelector('[aria-current="page"]')
      if (!indicator || !active) return 9999
      const box = indicator.getBoundingClientRect()
      const target = active.getBoundingClientRect()
      return Math.abs(box.x + box.width / 2 - target.x - target.width / 2)
    })
    await expect.poll(indicatorCenter).toBeLessThan(2)
    const result = await nav.evaluate(async (node) => {
      const indicator = node.querySelector('[data-tab-indicator]') ?? node.querySelector('.rb-pill-ink')?.previousElementSibling
      const target = Array.from(node.querySelectorAll<HTMLAnchorElement>('a')).find((link) => link.textContent?.includes('설정'))!
      if (!indicator) throw new Error('탭 선택 표시를 찾지 못했어요.')
      const center = (element: Element) => {
        const box = element.getBoundingClientRect()
        return box.x + box.width / 2
      }
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const before = center(indicator)
      target.click()
      const selected = target.getAttribute('aria-current')
      const loading = Boolean(document.querySelector('[aria-label="설정 화면을 불러오는 중"]'))
      // 프레임 수와 CSS 전환 시작 시점은 일치하지 않는다. 전환 시간 안에 실제 이동 중인 좌표를 확인한다.
      const deadline = performance.now() + 280
      let moving = before
      while (moving === before && performance.now() < deadline) {
        await nextFrame()
        moving = center(indicator)
      }
      const destination = center(target)
      // 네이티브 data: 모듈 평가 또는 첫 화면 렌더처럼 입력 직후 긴 동기 작업을 모의한다.
      const startedAt = performance.now()
      while (performance.now() - startedAt < 380) { /* 첫 화면 메인 스레드 작업 */ }
      await nextFrame()
      return { selected, loading, before, moving, destination, remaining: Math.abs(center(indicator) - center(target)) }
    })
    expect(result.selected).toBe('page')
    expect(result.loading).toBe(true)
    expect(result.moving).toBeGreaterThan(result.before)
    expect(result.moving).toBeLessThan(result.destination)
    expect(result.remaining).toBeLessThan(4)
    releaseModule()
    await expect(page.getByRole('link', { name: /AI 룩북 프로필/ })).toBeVisible()
  } finally {
    releaseModule()
  }
})
