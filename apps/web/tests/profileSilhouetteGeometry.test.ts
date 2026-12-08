import assert from 'node:assert/strict'
import test from 'node:test'
import { profileSilhouetteGeometry, interpolateProfileSilhouetteGeometry, sameProfileSilhouetteGeometry } from '../src/features/settings/utils/profileSilhouetteGeometry'
import type { BodyMeasurements } from '../src/features/settings/utils/styleProfileFields'

const empty: BodyMeasurements = { shoulderWidthCm: '', chestCircumferenceCm: '', waistCircumferenceCm: '', hipCircumferenceCm: '', thighCircumferenceCm: '', inseamCm: '' }

test('입력 부위별 비율은 독립적으로 변경되고 키·인심은 세로 비율에 반영한다', () => {
  const base = profileSilhouetteGeometry('average', empty, 176)
  const changed = profileSilhouetteGeometry('average', { ...empty, shoulderWidthCm: '50', chestCircumferenceCm: '110', waistCircumferenceCm: '95', hipCircumferenceCm: '110', thighCircumferenceCm: '70', inseamCm: '90' }, 190)
  for (const key of ['shoulder', 'chest', 'waist', 'hip', 'thigh', 'verticalScale'] as const) assert.ok(changed[key] > base[key])
  assert.ok(changed.crotchY < base.crotchY)
})

test('범위 밖 치수는 기본 도식으로 복귀하고 허용 범위 끝값도 좌표 한도를 넘지 않는다', () => {
  const base = profileSilhouetteGeometry('average', empty, null)
  assert.deepEqual(profileSilhouetteGeometry('average', { ...empty, shoulderWidthCm: '200', chestCircumferenceCm: '999', inseamCm: '999' }, 999), base)
  const max = profileSilhouetteGeometry('average', { ...empty, shoulderWidthCm: '80', chestCircumferenceCm: '200', waistCircumferenceCm: '200', hipCircumferenceCm: '200', thighCircumferenceCm: '150', inseamCm: '130' }, 100)
  assert.equal(max.shoulder, 28)
  assert.equal(max.chest, 27)
  assert.equal(max.waist, 27)
  assert.equal(max.hip, 27)
  assert.equal(max.thigh, 14)
  assert.equal(max.verticalScale, .82)
  assert.ok(max.waistY > 60 && max.kneeY < 160)
})

test('윤곽과 측정선 보간은 현재 프레임에서 목표까지 제한된 좌표로 이동한다', () => {
  const from = profileSilhouetteGeometry('average', empty, 176)
  const to = profileSilhouetteGeometry('broad', { ...empty, waistCircumferenceCm: '100', inseamCm: '90' }, 190)
  const middle = interpolateProfileSilhouetteGeometry(from, to, .5)
  assert.equal(middle.waist, (from.waist + to.waist) / 2)
  assert.equal(middle.crotchY, (from.crotchY + to.crotchY) / 2)
  assert.equal(middle.verticalScale, (from.verticalScale + to.verticalScale) / 2)
  assert.ok(sameProfileSilhouetteGeometry(interpolateProfileSilhouetteGeometry(from, to, -1), from))
  assert.ok(sameProfileSilhouetteGeometry(interpolateProfileSilhouetteGeometry(from, to, 2), to))
})
