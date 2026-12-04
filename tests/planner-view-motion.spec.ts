import { readFileSync } from 'node:fs'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

const date = '2026-12-02'
const animationId = 'planner-picker-view-transition'
const sampleSheet = process.env.WEARROOM_UI_PREVIEW_SHEET

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 갤러리와 목록 사이에서 같은 코디가 이동하고 선택을 유지한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.clock.setFixedTime(new Date(`${date}T03:00:00Z`))
    // 선택적인 사진 시트는 시각 검토에만 사용한다. 기본 테스트는 같은 임시 옷 데이터로 동작한다.
    if (sampleSheet) {
      const encoded = readFileSync(sampleSheet).toString('base64')
      await page.route('**/__picker-preview/*.svg', async (route) => {
        const index = Number(new URL(route.request().url()).pathname.match(/(\d+)\.svg$/)?.[1])
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${index % 2 * 627} ${Math.floor(index / 2) * 627} 627 627" width="627" height="627"><image href="data:image/png;base64,${encoded}" width="1254" height="1254"/></svg>`
        await route.fulfill({ contentType: 'image/svg+xml', body: svg })
      })
      mockApi.wardrobeItems = [
        createWardrobeItem({ id: 'preview-outer', category: 'outer', name: '코튼 재킷' }),
        createWardrobeItem({ id: 'preview-knit', category: 'top', name: '케이블 니트' }),
        createWardrobeItem({ id: 'preview-pants', category: 'bottom', name: '울 슬랙스' }),
        createWardrobeItem({ id: 'preview-shoes', category: 'shoes', name: '페니 로퍼' }),
      ].map((item, index) => ({ ...item, displayImageAsset: { deliveryUrl: `http://127.0.0.1:4173/__picker-preview/${index}.svg` } }))
    }
    const compositions = [[0, 2], [0, 1, 2, 3], [1, 2], [1, 2, 3], [0, 3]]
    mockApi.outfits = Array.from({ length: 10 }, (_, index) => createOutfit({
      id: `view-motion-${index}`, name: `스타일 코디 ${index + 1}`,
      createdAt: `2026-11-${30 - index}T00:00:00Z`,
      ...(sampleSheet ? { items: compositions[index % compositions.length].map((itemIndex, layerOrder) => ({
        wardrobeItemId: mockApi.wardrobeItems[itemIndex].id, layerOrder,
      })) } : {}),
    }))
    await page.goto(`/plan?view=today&date=${date}`)
    await page.getByRole('button', { name: '코디북에서 고르기', exact: true }).click()
    const picker = page.getByRole('dialog', { name: '코디 고르기' })
    const gallery = picker.getByRole('region', { name: '코디 탐색' })
    const focused = gallery.locator('[data-picker-focused="true"]')
    const motionFrames = async () => focused.evaluate((element, id) => element.getAnimations()
      .filter(animation => animation.id === id)
      .flatMap(animation => (animation.effect as KeyframeEffect).getKeyframes()), animationId)
    const finishMotion = () => gallery.evaluate((root, id) => {
      for (const animation of root.getAnimations({ subtree: true })) if (animation.id === id) animation.finish()
    }, animationId)

    await picker.getByRole('button', { name: '다음 코디', exact: true }).click()
    await expect(focused).toHaveAttribute('data-picker-outfit-id', 'view-motion-1')
    await expect(picker.locator('footer')).toContainText('스타일 코디 2')
    if (sampleSheet && viewport.width === 390) {
      await page.screenshot({ path: testInfo.outputPath('motion-before.png'), animations: 'disabled' })
    }
    await picker.getByRole('button', { name: '목록 보기', exact: true }).click()
    await expect(gallery).toHaveAttribute('data-view', 'list')
    await expect(focused).toHaveAttribute('aria-pressed', 'true')
    await expect(focused).toHaveAttribute('data-picker-outfit-id', 'view-motion-1')
    const frames = await motionFrames()
    expect(frames).toHaveLength(2)
    expect(frames[0].transform).not.toBe(frames[1].transform)
    expect(frames[0].opacity).toBe('1')

    // 실제 브라우저 트윈의 중간 프레임과 최종 배치가 같은 코디를 보여주는지 기록한다.
    if (viewport.width === 390 && sampleSheet) {
      for (const frame of [0, 45, 90, 145, 215, 295, 390]) {
        await gallery.evaluate((root, { id, frame }) => {
          for (const animation of root.getAnimations({ subtree: true })) {
            if (animation.id === id) { animation.pause(); animation.currentTime = frame }
          }
        }, { id: animationId, frame })
        await page.screenshot({ path: testInfo.outputPath(`motion-list-${frame}.png`), animations: 'allow' })
      }
    } else if (viewport.width === 390) {
      await gallery.evaluate((root, id) => {
        for (const animation of root.getAnimations({ subtree: true })) {
          if (animation.id === id) { animation.pause(); animation.currentTime = 120 }
        }
      }, animationId)
      await page.screenshot({ path: testInfo.outputPath('gallery-to-list-mid.png'), animations: 'allow' })
    }
    await finishMotion()
    await page.screenshot({ path: testInfo.outputPath('list-settled.png'), animations: 'disabled' })

    // 목록에서 먼 코디를 골라도 고정된 보기 전환 버튼으로 갤러리에 돌아간다.
    await gallery.locator('[data-picker-outfit-id="view-motion-8"]').click()
    await expect(focused).toHaveAttribute('data-picker-outfit-id', 'view-motion-8')
    await picker.getByRole('button', { name: '갤러리 보기', exact: true }).click()
    await expect(gallery).toHaveAttribute('data-view', 'gallery')
    await expect(focused).toHaveAttribute('data-picker-outfit-id', 'view-motion-8')
    expect(await motionFrames()).toHaveLength(2)
    await finishMotion()
    await expect(picker.locator('footer')).toContainText('스타일 코디 9')
    await expect(picker.getByRole('group', { name: '코디 썸네일' }).getByRole('button', { name: '스타일 코디 9', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.screenshot({ path: testInfo.outputPath('gallery-settled.png'), animations: 'disabled' })

    // 빠른 반대 전환은 이전 모션을 종료하고 최종 보기만 남긴다.
    await picker.getByRole('button', { name: '목록 보기', exact: true }).click()
    await picker.getByRole('button', { name: '갤러리 보기', exact: true }).click()
    await expect(gallery).toHaveAttribute('data-view', 'gallery')
    await finishMotion()
    await expect(focused).toHaveAttribute('data-picker-outfit-id', 'view-motion-8')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await picker.getByRole('button', { name: '목록 보기', exact: true }).click()
    await expect(gallery).toHaveAttribute('data-view', 'list')
    expect(await motionFrames()).toHaveLength(0)
    expect(mockApi.operations).not.toContain('SetPlannerEntry')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  })
}
