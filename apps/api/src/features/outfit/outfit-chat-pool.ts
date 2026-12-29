import type { OutfitCombination, OutfitRequestPreferences, StyleRuleItem } from './outfit-style-rules.js'

/** 조합을 만들 때 한 역할에 몰리지 않도록 비교할 의류 수를 제한한다. */
export const chatRoleLimits = {
  top: 10, bottom: 8, outer: 6, midlayer: 4, dress: 4, shoes: 6, accessory: 2,
}

/** 요청이 구체적일수록 줄이는 고유 의류 상한이다. 같은 옷이 여러 조합에 있어도 한 번만 센다. */
export function chatItemBudget(fixedCount: number, request?: OutfitRequestPreferences) {
  if (fixedCount >= 2) return 10
  if (fixedCount === 1) return 20
  if (request?.candidateItemIds?.length || request?.preferredColorItemIds?.length || request?.strictColorScheme) return 24
  return request?.occasion || request?.comfortPreferred || request?.mood || request?.brightness ? 34 : 40
}

/** 고정 옷과 요청에 맞는 옷부터 확보하고 남은 자리에는 다른 디자인·색·핏·보온 단계도 포함한다. */
export function selectChatRoleItems<T extends StyleRuleItem>(
  sorted: T[], limit: number, pinned: ReadonlySet<string>,
  priority: (item: T) => boolean, fresh: T[], signature: (item: T) => string,
) {
  if (sorted.length <= limit) return sorted
  const fixed = sorted.filter(item => pinned.has(item.id))
  const selected = new Set<T>(fixed)
  function takeDistinct(group: T[], key: (item: T) => string | null) {
    const seen = new Set([...selected].map(key))
    for (const item of group) {
      if (selected.size >= limit) break
      const value = key(item)
      if (seen.has(value)) continue
      selected.add(item)
      seen.add(value)
    }
  }
  // 명시한 옷과 색을 먼저 확보한다. 부츠 색상별 후보가 스니커즈 한 종류를 밀어내지 않게 한다.
  const prioritized = sorted.filter(priority)
  takeDistinct(prioritized, signature)
  takeDistinct(prioritized, item => item.id)
  takeDistinct(sorted, item => item.subcategory)
  takeDistinct([...fresh, ...sorted], signature)
  takeDistinct(sorted, item => item.id)
  return [...selected]
}

/**
 * 검증된 조합을 통째로 확보해 후보 축소 때문에 필요한 옷이 빠지지 않게 한다.
 * 첫 조합 다음에는 다른 이너와 기준 옷도 비교할 수 있게 하고, 남은 자리는 기존 순위대로 채운다.
 * 남겨진 옷으로 가능한 조합을 모두 반환해 모델이 고른 구성을 서버가 다시 검증한다.
 */
export function limitChatWardrobe<T extends StyleRuleItem>(
  ranked: OutfitCombination<T>[], limit: number, candidates?: ReadonlySet<string>,
) {
  const selected = new Set<string>()
  const fits = ({ items }: OutfitCombination<T>) =>
    selected.size + items.length <= limit || selected.size + items.filter(item => !selected.has(item.id)).length <= limit
  const include = ({ items }: OutfitCombination<T>) => {
    for (const item of items) selected.add(item.id)
  }
  // 조합의 첫 옷은 이너 또는 원피스다. 첫 추천 외에 최대 두 가지 대안을 확보한다.
  for (let i = 0; i < 3; i++) {
    let best: OutfitCombination<T> | undefined
    let bestDiversity = 0
    for (const option of ranked) {
      if (!fits(option)) continue
      const freshTop = !selected.has(option.items[0].id)
      const freshAnchor = option.items.some(item =>
        (candidates ? candidates.has(item.id) : item.category === 'outer') && !selected.has(item.id))
      const freshBottom = option.items.some(item => item.category === 'bottom' && !selected.has(item.id))
      const freshShoes = option.items.some(item => item.category === 'shoes' && !selected.has(item.id))
      const diversity = Number(freshTop) * 8 + Number(freshAnchor) * 4 + Number(freshBottom) * 2 + Number(freshShoes)
      if (diversity > bestDiversity) {
        best = option
        bestDiversity = diversity
      }
      if (i === 0 || diversity === 15) break
    }
    if (!best) break
    include(best)
  }
  for (const option of ranked) {
    if (selected.size === limit) break
    if (fits(option)) include(option)
  }
  return ranked.filter(({ items }) => items.every(item => selected.has(item.id)))
}
