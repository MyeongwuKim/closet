import assert from 'node:assert/strict'
import test from 'node:test'
import { dragPhotoCrop, fitPhoto, keepCropInView } from '../src/features/closet/utils/wardrobePhotoCrop'

const viewport = { width: 300, height: 400 }
const source = { width: 900, height: 1200 }
const crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
const photo = fitPhoto(viewport, source, crop)

test('중앙 정렬된 선택 범위를 안으로 줄일 때 원본 표시 위치와 배율을 유지한다', () => {
  const next = dragPhotoCrop(crop, 'nw', { x: 0.1, y: 0.1 })
  assert.deepEqual(keepCropInView(viewport, photo, next), photo)
})

test('네 모서리에서 잘린 부분을 다시 넓혀도 손잡이가 화면 안에 남는다', () => {
  for (const corner of ['nw', 'ne', 'sw', 'se'] as const) {
    const next = dragPhotoCrop(crop, corner, {
      x: corner.includes('w') ? -0.2 : 0.2,
      y: corner.includes('n') ? -0.1 : 0.1,
    })
    const result = keepCropInView(viewport, photo, next)
    assert.ok(result.width < photo.width)
    assert.ok(Math.abs(result.width / result.height - source.width / source.height) < 1e-6)
    assert.ok(result.x + result.width * next.x >= -1e-6)
    assert.ok(result.y + result.height * next.y >= -1e-6)
    assert.ok(result.x + result.width * (next.x + next.width) <= viewport.width + 1e-6)
    assert.ok(result.y + result.height * (next.y + next.height) <= viewport.height + 1e-6)
  }
})
