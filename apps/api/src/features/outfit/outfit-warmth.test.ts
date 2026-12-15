import assert from 'node:assert/strict'
import test from 'node:test'
import { garmentWarmth, warmthFit, warmthRange } from './outfit-warmth.js'

test('체감 기온 경계에서 목표 범위를 바꾸고 소수점 기온을 반올림하지 않는다', () => {
  const cases = [
    [-10, 7, 9], [-0.1, 7, 9], [0, 6, 7], [4.9, 6, 7], [5, 5, 6], [8.9, 5, 6],
    [9, 4, 5], [12, 3, 4], [17, 2, 3], [20, 1, 2], [23, 1, 2], [28, 1, 1],
  ]
  for (const [temperature, min, max] of cases) assert.deepEqual(warmthRange(temperature), [min, max])
})

test('소재와 조직은 중복 가산하지 않고 두께와 낮은 확신도를 우선한다', () => {
  const wool = {
    layerRole: 'mid', silhouette: 'regular', pattern: 'solid', material: 'wool',
    texture: 'cableKnit', warmth: 'medium', formality: 0.4, confidence: 0.9,
  } as const
  assert.equal(garmentWarmth(wool), 2.5)
  assert.equal(garmentWarmth({ ...wool, warmth: 'light' }), 1)
  assert.equal(garmentWarmth({ ...wool, warmth: 'heavy' }), 3)
  assert.equal(garmentWarmth({ ...wool, warmth: 'unknown' }), 2)
  assert.equal(garmentWarmth({ ...wool, confidence: 0.35 }), 2)
  assert.equal(garmentWarmth({ ...wool, material: 'linen', texture: 'smooth' }), 1.5)
})

test('8도에 충분한 겹침은 감점하고 영하에는 같은 카디건을 허용한다', () => {
  assert.equal(warmthFit(8, 2, 0, 4).penalty, 0)
  assert.ok(warmthFit(8, 2, 2, 4).penalty > 0)
  assert.equal(warmthFit(-2, 2, 2, 4).penalty, 0)
})
