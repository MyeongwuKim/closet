import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

const aiImage = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="120" height="160"%3E%3Crect width="120" height="160" fill="tan"/%3E%3C/svg%3E'
const fixedDate = '2026-11-23T12:00:00+09:00'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: Masonry 코디북과 화보의 선택·필터·상세·배정을 이어서 사용한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: viewport.width === 390 ? 'no-preference' : 'reduce' })
    await page.clock.setFixedTime(new Date(fixedDate))
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'top', name: '셔츠' }),
      createWardrobeItem({ id: 'bottom', name: '슬랙스', category: 'bottom' }),
      createWardrobeItem({ id: 'outer', name: '재킷', category: 'outer' }),
      createWardrobeItem({ id: 'shoes', name: '로퍼', category: 'shoes' }),
      createWardrobeItem({ id: 'archived', name: '이전 코트', category: 'outer', archivedAt: '2026-10-01T00:00:00Z' }),
    ]
    const items = (ids: string[]) => ids.map((wardrobeItemId, layerOrder) => ({ wardrobeItemId, layerOrder }))
    const first = createOutfit({
      id: 'look-first', name: '첫 번째 출근 코디', style: 'casual', seasons: ['spring'],
      createdAt: '2026-11-23T00:00:00Z', items: items(['top', 'bottom', 'outer', 'shoes']),
      generations: [{ status: 'completed', imageAsset: { deliveryUrl: aiImage } }],
    })
    const second = createOutfit({
      id: 'look-second', name: '두 번째 주말 코디', style: 'casual', seasons: ['spring'],
      createdAt: '2026-11-22T00:00:00Z', items: items(['top', 'bottom', 'shoes']),
    })
    mockApi.outfits = [first, second, createOutfit({
      id: 'look-archived', name: '삭제한 옷 코디', style: 'casual', seasons: ['spring'],
      createdAt: '2026-11-21T00:00:00Z', items: items(['archived', 'bottom']),
    }), createOutfit({
      id: 'look-summer', name: '여름 코디', style: 'classic', seasons: ['summer'],
      createdAt: '2026-11-20T00:00:00Z', items: items(['top', 'bottom']),
    })]

    const requests: Array<Record<string, unknown>> = []
    page.on('request', (request) => {
      if (!request.url().endsWith('/graphql') || request.method() !== 'POST') return
      const { query, variables } = request.postDataJSON()
      if (query.includes('query OutfitPage(')) requests.push(variables.input)
    })

    await page.goto('/lookbook')
    const archive = page.locator('.lookbook-archive-grid')
    const cards = archive.locator('[data-outfit-id]')
    await expect(cards).toHaveCount(4)
    await expect(archive.locator('[data-featured="true"]')).toHaveCount(0)
    // CSS 재배치가 완료되면 서로 다른 표지 높이가 실제 열에서 겹치지 않는다.
    await expect.poll(() => cards.evaluateAll(elements => {
      const bounds = elements.map(element => element.getBoundingClientRect())
      return bounds.every((a, i) => bounds.slice(i + 1).every(b => (
        a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1
      )))
    })).toBe(true)
    const sizes = await archive.locator('.lookbook-cover-visual').evaluateAll(elements =>
      elements.map(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height })),
    )
    expect(sizes[0].width).toBeCloseTo(sizes[1].width, 0)
    expect(sizes[0].height).toBeGreaterThan(sizes[1].height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    const season = page.getByRole('radiogroup', { name: '계절 필터' }).getByRole('radio', { name: '봄' })
    await expect(season.locator('.registration-icon')).toBeVisible()
    await season.click()
    await page.getByRole('button', { name: '스타일 전체', exact: true }).click()
    await page.getByRole('dialog', { name: '스타일 선택' }).getByRole('button', { name: '캐주얼', exact: true }).click()
    await expect(cards).toHaveCount(3)
    await expect.poll(() => requests.at(-1)).toMatchObject({ season: 'spring', style: 'casual' })
    await page.screenshot({ path: testInfo.outputPath('lookbook-masonry.png'), animations: 'disabled' })

    const open = page.getByRole('button', { name: '화보 보기', exact: true })
    const list = page.getByRole('button', { name: '목록 보기', exact: true })
    const modeSwitch = page.getByRole('group', { name: '코디북 보기 방식' })
    const switchBounds = await modeSwitch.boundingBox()
    const seasonBounds = await season.boundingBox()
    await expect(list).toHaveAttribute('aria-pressed', 'true')
    const transition = await open.evaluate(async button => {
      ;(button as HTMLButtonElement).click()
      await new Promise(requestAnimationFrame)
      const animations = document.querySelector('.catalog-results')?.getAnimations() ?? []
      await Promise.all(animations.map(animation => animation.finished))
      return animations.length
    })
    expect(transition).toBe(viewport.width === 390 ? 1 : 0)
    await expect(open).toHaveAttribute('aria-pressed', 'true')
    expect(await modeSwitch.boundingBox()).toEqual(switchBounds)
    expect(await season.boundingBox()).toEqual(seasonBounds)
    await expect(season).toBeChecked()
    const gallery = page.getByRole('region', { name: '코디북 화보' })
    const active = gallery.locator('.lookbook-editorial-slide[data-offset="0"]')
    await expect(active).toHaveAttribute('data-outfit-id', first.id)
    await expect(gallery.locator('.lookbook-editorial-back-sheet')).toBeVisible()
    await expect(page.getByRole('button', { name: '코디북 필터', exact: true })).toBeVisible()
    await expect(active.getByRole('img', { name: `${first.name} AI 룩북 이미지` })).toBeVisible()
    await expect(gallery.getByRole('progressbar', { name: '화보 진행' })).toHaveAttribute('aria-valuenow', '1')
    await expect(gallery.getByRole('button', { name: '이전 코디', exact: true })).toBeDisabled()
    const stage = gallery.locator('.lookbook-editorial-stage')
    const bounds = (await stage.boundingBox())!
    const assignBounds = (await gallery.getByRole('button', { name: '플래너에 담기', exact: true }).boundingBox())!
    const regionBounds = (await page.getByRole('region', { name: '코디북 화보 탐색', exact: true }).boundingBox())!
    expect(assignBounds.y + assignBounds.height).toBeLessThanOrEqual(regionBounds.y + regionBounds.height)
    await expect.poll(() => page.getByRole('region', { name: '코디북 화보 탐색', exact: true }).evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
    // 살짝 밀고 놓으면 원래 지면으로 돌아온다. 모션 축소 설정에서도 선택은 유지한다.
    await page.mouse.move(bounds.x + bounds.width * .6, bounds.y + bounds.height * .5)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width * .56, bounds.y + bounds.height * .5, { steps: 4 })
    await page.mouse.up()
    await expect(stage).not.toHaveAttribute('data-moving', 'true')
    await expect(active).toHaveAttribute('data-outfit-id', first.id)
    await page.mouse.move(bounds.x + bounds.width * .73, bounds.y + bounds.height * .5)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width * .25, bounds.y + bounds.height * .5, { steps: 10 })
    if (viewport.width === 390) {
      await expect(stage).toHaveAttribute('data-moving', 'true')
      expect(await stage.evaluate(element => element.style.getPropertyValue('--editorial-rotation'))).not.toBe('0deg')
    }
    await page.mouse.up()
    await expect(active).toHaveAttribute('data-outfit-id', second.id)
    await expect(gallery.getByRole('progressbar', { name: '화보 진행' })).toHaveAttribute('aria-valuenow', '2')
    await page.screenshot({ path: testInfo.outputPath('lookbook-editorial.png'), animations: 'disabled' })

    // 상세를 닫아도 같은 화보에 남고, 목록으로 돌아와 재진입해도 선택된 저장 코디를 잃지 않는다.
    await gallery.getByRole('button', { name: '상세 보기', exact: true }).click()
    const detail = page.getByRole('dialog', { name: `${second.name} 코디 상세`, exact: true })
    await expect(detail).toBeVisible()
    expect(await detail.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Shift+Tab')
    expect(await detail.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await detail.getByRole('button', { name: '코디북으로 돌아가기', exact: true }).click()
    await expect(detail).toHaveCount(0)
    await expect(active).toHaveAttribute('data-outfit-id', second.id)
    await expect(gallery.getByRole('button', { name: '상세 보기', exact: true })).toBeFocused()
    await list.click()
    await expect(gallery).toHaveCount(0)
    await expect(list).toBeFocused()
    await expect(list).toHaveAttribute('aria-pressed', 'true')
    expect(await modeSwitch.boundingBox()).toEqual(switchBounds)
    await expect(season).toBeChecked()
    await expect(page.getByRole('button', { name: '스타일 캐주얼', exact: true })).toBeVisible()
    await expect(cards).toHaveCount(3)

    // 서랍의 기존 이미지 보기 설정도 화보에 적용된다.
    await page.getByRole('button', { name: '코디북 필터', exact: true }).click()
    const drawer = page.getByRole('dialog', { name: '코디북 필터', exact: true })
    await drawer.getByRole('switch', { name: 'AI 룩북으로 보기' }).click()
    await drawer.getByRole('button', { name: '코디 보기', exact: true }).click()
    await expect(page).toHaveURL(/view=items/)
    await open.click()
    await expect(active).toHaveAttribute('data-outfit-id', second.id)
    await gallery.getByRole('button', { name: '이전 코디', exact: true }).click()
    await expect(active).toHaveAttribute('data-outfit-id', first.id)
    await expect(active.getByRole('img', { name: `${first.name} AI 룩북 이미지` })).toHaveCount(0)
    await gallery.getByRole('button', { name: 'LOOK 03', exact: true }).click()
    await expect(active).toHaveAttribute('data-outfit-id', 'look-archived')
    await expect(gallery.getByRole('button', { name: '플래너에 담기', exact: true })).toBeDisabled()
    expect(mockApi.operations).not.toContain('SetPlannerEntry')

    await expect(gallery.locator('.lookbook-editorial-back-sheet')).toHaveCount(0)
    // 화보에서도 공통 상단 필터를 바꿀 수 있고 결과가 없는 상태에서 목록으로 복귀할 수 있다.
    const summer = page.getByRole('radiogroup', { name: '계절 필터' }).getByRole('radio', { name: '여름' })
    await summer.click()
    await expect(page.getByRole('heading', { name: '여름 코디가 없어요' })).toBeVisible()
    await expect(open).toHaveAttribute('aria-pressed', 'true')
    await season.click()
    await expect(active).toHaveAttribute('data-outfit-id', 'look-archived')

    if (viewport.width === 1440) {
      // 기존 날짜 선택 다이얼로그의 실제 저장 경로를 그대로 사용한다.
      await gallery.getByRole('button', { name: '이전 코디', exact: true }).click()
      await expect(active).toHaveAttribute('data-outfit-id', second.id)
      await gallery.getByRole('button', { name: '플래너에 담기', exact: true }).click()
      const assignment = page.getByRole('dialog', { name: '플래너에 담기', exact: true })
      await expect(assignment).toContainText(second.name)
      await assignment.getByRole('button', { name: '이 날짜에 담기', exact: true }).click()
      await expect(page).toHaveURL(/\/plan\?view=today&date=2026-11-23$/)
      expect(mockApi.plannerEntries[0]?.outfit).toMatchObject({ name: second.name, plannerOnly: true })
      expect(mockApi.plannerEntries[0]?.outfit?.id).not.toBe(second.id)
      expect(mockApi.outfits.find(outfit => outfit.id === second.id)).toEqual(second)
    }
  })
}

test('화보에서 다음 페이지를 가져올 때 현재 코디를 유지하고 끝에서 이어서 탐색한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.outfits = Array.from({ length: 10 }, (_, index) => createOutfit({
    id: `page-look-${index + 1}`, name: `화보 코디 ${index + 1}`,
    createdAt: `2026-11-${String(28 - index).padStart(2, '0')}T00:00:00Z`,
  }))
  const cursors: string[] = []
  let release!: () => void
  const nextPageGate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/graphql', async route => {
    const { query, variables } = route.request().postDataJSON()
    if (!query.includes('query OutfitPage(')) return route.fallback()
    const cursor = variables.input.cursor
    if (cursor) {
      cursors.push(cursor)
      await nextPageGate
    }
    const start = cursor ? 8 : 0
    const outfits = mockApi.outfits.slice(start, start + 8).map(outfit => ({
      ...outfit,
      items: outfit.items.map(item => ({ ...item, wardrobeItem: mockApi.wardrobeItems.find(wardrobe => wardrobe.id === item.wardrobeItemId) })),
    }))
    await route.fulfill({ json: { data: { outfitPage: {
      items: outfits, totalCount: mockApi.outfits.length, hasNextPage: start === 0, nextCursor: start === 0 ? '8' : null,
    } } } })
  })
  try {
    await page.goto('/lookbook')
    await page.getByRole('button', { name: '화보 보기', exact: true }).click()
    const gallery = page.getByRole('region', { name: '코디북 화보' })
    const active = gallery.locator('.lookbook-editorial-slide[data-offset="0"]')
    for (let position = 1; position <= 7; position++) {
      await expect(active).toHaveAttribute('data-outfit-id', `page-look-${position}`)
      await gallery.getByRole('button', { name: '다음 코디', exact: true }).click()
    }
    await expect(active).toHaveAttribute('data-outfit-id', 'page-look-8')
    await expect.poll(() => cursors).toContain('8')
    release()
    await expect(gallery.getByRole('button', { name: '다음 코디', exact: true })).toBeEnabled()
    // 사전 조회는 현재 보고 있는 코디를 바꾸지 않는다.
    await expect(active).toHaveAttribute('data-outfit-id', 'page-look-8')
    await gallery.getByRole('button', { name: '다음 코디', exact: true }).click()
    await expect(active).toHaveAttribute('data-outfit-id', 'page-look-9')
    await gallery.getByRole('button', { name: '다음 코디', exact: true }).click()
    await expect(active).toHaveAttribute('data-outfit-id', 'page-look-10')
    await expect(gallery.getByRole('button', { name: /다음 코디/ })).toBeDisabled()
    expect(cursors).toEqual(['8'])
    expect(mockApi.operations).not.toContain('SetPlannerEntry')
  } finally {
    release()
  }
})


test('목록과 화보를 전환해도 같은 필터의 목록 스크롤 위치를 복원한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.outfits = Array.from({ length: 10 }, (_, index) => createOutfit({ id: `scroll-look-${index}`, name: `저장 코디 ${index + 1}` }))
  await page.goto('/lookbook')
  const region = page.getByRole('region', { name: '코디북 목록', exact: true })
  await expect(region.locator('[data-outfit-id]')).toHaveCount(10)
  await expect.poll(() => region.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(160)
  await region.evaluate(element => element.scrollTo({ top: 160, behavior: 'instant' }))
  await expect.poll(() => region.evaluate(element => element.scrollTop)).toBe(160)
  await page.getByRole('button', { name: '화보 보기', exact: true }).click()
  const galleryRegion = page.getByRole('region', { name: '코디북 화보 탐색', exact: true })
  await expect(galleryRegion.getByRole('region', { name: '코디북 화보', exact: true })).toBeVisible()
  await expect.poll(() => galleryRegion.evaluate(element => element.scrollTop)).toBe(0)
  await page.getByRole('button', { name: '목록 보기', exact: true }).click()
  await expect.poll(() => region.evaluate(element => element.scrollTop)).toBe(160)
})
