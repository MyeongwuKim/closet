import type { BodyBuild } from '../stores/useStyleProfileStore'
import { detailedBodyFields, validMeasurement, type BodyMeasurements, type DetailedBodyKey } from './styleProfileFields'

const presets = {
  slim: { shoulder: 18, chest: 15, waist: 13, hip: 15, thigh: 7 },
  average: { shoulder: 21, chest: 18, waist: 16, hip: 17, thigh: 8.5 },
  athletic: { shoulder: 25, chest: 21, waist: 17, hip: 18, thigh: 10 },
  broad: { shoulder: 24, chest: 23, waist: 21, hip: 21, thigh: 11 },
} satisfies Record<BodyBuild, Record<string, number>>

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/** 치수 원본이나 저장 검증을 바꾸지 않고, 제한된 SVG 좌표 안에서 입력한 부위의 비율만 표현한다. */
export function profileSilhouetteGeometry(bodyBuild: BodyBuild | null, measurements: BodyMeasurements, height?: number | null) {
  const preset = presets[bodyBuild ?? 'average']
  const measurement = (key: DetailedBodyKey) => {
    const field = detailedBodyFields.find(entry => entry.key === key)!
    return validMeasurement(measurements[key], field.min, field.max)
  }
  // 둘레는 정면 너비가 아니므로 기준 도식의 비례 변화만 표현한다. 체중으로 둘레를 역산하지 않는다.
  const width = (key: DetailedBodyKey, fallback: number, reference: number, base: number, min: number, max: number) => {
    const value = measurement(key)
    return value === null ? fallback : clamp(value / reference * base, min, max)
  }
  const shoulder = width('shoulderWidthCm', preset.shoulder, 42, 21, 14, 28)
  const chest = width('chestCircumferenceCm', preset.chest, 90, 18, 12, 27)
  const waist = width('waistCircumferenceCm', preset.waist, 75, 16, 10, 27)
  const hip = width('hipCircumferenceCm', preset.hip, 95, 17, 12, 27)
  const thigh = width('thighCircumferenceCm', preset.thigh, 56, 8.5, 5, 14)
  const validHeight = height != null && Number.isFinite(height) && height >= 100 && height <= 250 ? height : null
  const verticalScale = validHeight === null ? 1 : clamp(validHeight / 176, .82, 1.10)
  const inseam = measurement('inseamCm')
  const inseamRatio = inseam === null ? null : clamp(inseam / (validHeight ?? 176), .32, .56)
  // 발을 고정하고 인심 비중을 골반·가랑이 높이에 분배해 상하체 비율이 변하도록 한다.
  const crotchY = inseamRatio === null ? 112 : 112 - (inseamRatio - .43) * 115
  const hipY = crotchY - 15
  const waistY = hipY - 15
  const thighY = crotchY + 10
  const kneeY = crotchY + (160 - crotchY) * .53
  return { shoulder, chest, waist, hip, thigh, verticalScale, waistY, hipY, crotchY, thighY, kneeY }
}

export type ProfileSilhouetteGeometry = ReturnType<typeof profileSilhouetteGeometry>

/** 윤곽과 측정선이 공유하는 좌표를 같은 진행률로 보간한다. 시각적 한도 내에서만 움직인다. */
export function interpolateProfileSilhouetteGeometry(from: ProfileSilhouetteGeometry, to: ProfileSilhouetteGeometry, progress: number): ProfileSilhouetteGeometry {
  const amount = clamp(progress, 0, 1)
  if (amount === 0) return from
  if (amount === 1) return to
  return Object.fromEntries((Object.keys(from) as Array<keyof ProfileSilhouetteGeometry>).map(key => [
    key, from[key] + (to[key] - from[key]) * amount,
  ])) as ProfileSilhouetteGeometry
}

export function sameProfileSilhouetteGeometry(left: ProfileSilhouetteGeometry, right: ProfileSilhouetteGeometry) {
  return (Object.keys(left) as Array<keyof ProfileSilhouetteGeometry>).every(key => left[key] === right[key])
}
