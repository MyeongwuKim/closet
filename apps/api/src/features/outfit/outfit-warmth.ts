import type { FashionItemAttributes, ThermalRecommendationContext } from '@closet/types'

/** 체감 기온별 상체 목표 범위다. 수치는 착장 비교용이며 실측 보온 단위가 아니다. */
export function warmthRange(temperature: number): [number, number] {
  if (temperature >= 28) return [1, 1]
  if (temperature >= 23) return [1, 2]
  if (temperature >= 20) return [1, 2]
  if (temperature >= 17) return [2, 3]
  if (temperature >= 12) return [3, 4]
  if (temperature >= 9) return [4, 5]
  if (temperature >= 5) return [5, 6]
  if (temperature >= 0) return [6, 7]
  return [7, 9]
}

/** 두께가 불명확하면 중간값을 쓰고 보통 두께에만 신뢰할 수 있는 소재·조직 보정을 한 번 적용한다. */
export function garmentWarmth({ warmth, material, texture, confidence }: FashionItemAttributes) {
  if (warmth === 'light') return 1
  if (warmth === 'heavy') return 3
  if (warmth === 'medium' && confidence >= 0.6) {
    if (material === 'wool' || texture === 'quilted' || texture === 'fuzzy' || texture === 'boucle' || texture === 'cableKnit') return 2.5
    if (material === 'linen') return 1.5
  }
  return 2
}

/** 상체 합산과 목표 범위의 거리로 후보를 비교한다. 체감 기록은 실제 날씨를 바꾸지 않고 목표만 최대 0.6점 이동한다. */
export function warmthFit(
  temperature: number,
  base: number,
  middle: number,
  outer: number,
  context?: ThermalRecommendationContext,
) {
  const [min, max] = warmthRange(temperature)
  const strength = context && Number.isFinite(context.strength) ? Math.max(0, Math.min(context.strength, 0.6)) : 0
  const adjustment = context?.direction === 'warmer' ? strength : context?.direction === 'cooler' ? -strength : 0
  const total = base + middle + outer
  const gap = Math.max(0, min + adjustment - total, total - max - adjustment)
  const redundant = middle > 0 && base + outer >= min + adjustment
  const missingOuter = temperature < 12 && !outer
  const penalty = gap + (redundant ? 1 : 0) + (missingOuter ? 1 : 0)
  const lightPreference = temperature >= 23 ? 0.5 : temperature >= 20 ? 0.25 : 0
  return { penalty, score: -3 * penalty - (middle && outer ? 0.3 : 0) - lightPreference * base }
}
