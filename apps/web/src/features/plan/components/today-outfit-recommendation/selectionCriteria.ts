import type { TodayOutfitRecommendation } from '@closet/types'

/** 여러 옷을 함께 판단한 근거는 해당 옷이 모두 남아 있을 때만 표시한다. */
export function getRecommendationCriteria({
  selectionCriteria,
  items,
}: Pick<TodayOutfitRecommendation, 'selectionCriteria' | 'items'>) {
  if (!Array.isArray(selectionCriteria)) return null
  return selectionCriteria.filter(criterion =>
    typeof criterion?.label === 'string' && criterion.label.trim() &&
    typeof criterion.value === 'string' && criterion.value.trim() &&
    Array.isArray(criterion.itemIds) && criterion.itemIds.every(id => items.some(item => item.id === id)),
  )
}

/** 카드에는 계절 배지와 날씨 요약 외에 조합을 고른 기준 한 가지를 노출한다. */
export function recommendationPreview(
  recommendation: TodayOutfitRecommendation,
  criteria = getRecommendationCriteria(recommendation),
) {
  if (!criteria) return recommendation.summary
  const point = criteria.find(({ itemIds, label }) =>
    !itemIds.length && label !== '계절' && label !== '날씨',
  )
  return point ? `${point.label} · ${point.value}` : null
}
