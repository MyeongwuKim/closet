import { createHash } from 'node:crypto'
import { isOutfitTip } from './outfit-conversation.js'
import type { OutfitCombination, StyleRuleItem } from './outfit-style-rules.js'

type Combination = OutfitCombination<StyleRuleItem>
type Look = { candidateId: string; tip: string }
export type OutfitSelection = {
  model: string
  candidateId: string
  looks?: Look[]
  conversationScope?: 'new' | 'continue'
}

/** 후보 목록 전체를 모델이나 사용권 저장소에 복제하지 않고, 순서·조합 구성·옷 수정 시각까지 키에 반영한다. */
export function chatPoolKey(combinations: OutfitCombination<StyleRuleItem & { updatedAt: Date }>[]) {
  const hash = createHash('sha256')
  const versions = new Map<string, Date>()
  for (const { id, items } of combinations) {
    hash.update(JSON.stringify([id, items.map(item => item.id)]))
    for (const item of items) versions.set(item.id, item.updatedAt)
  }
  return hash.update(JSON.stringify([...versions])).digest('hex')
}

/** 조합의 첫 옷은 이너 또는 원피스다. 겉옷·신발만 바뀐 결과는 같은 착장으로 처리한다. */
export function basePair({ items }: Combination, fixed: string[] = []) {
  const bottom = items.find(item => item.category === 'bottom' || item.additionalCategories?.includes('bottom'))
  // 상하의를 모두 고정한 변경 요청에서는 다른 겉옷도 별개의 대안이다.
  const fixedBase = fixed.includes(items[0].id) && (!bottom || fixed.includes(bottom.id))
  const outer = fixedBase ? items.find(item => item.category === 'outer') : undefined
  return JSON.stringify([items[0].id, bottom?.id, outer?.id])
}

/** 보온과 배색을 통과한 예시는 새로운 옷을 많이 포함하는 순으로 압축한다. 모델은 예시 밖의 조합도 만들 수 있다. */
export function chatExamples(combinations: Combination[], numbers: Map<string, number>) {
  const counts = new Map<string, number>()
  const examples = []
  // 첫 예시는 서버 1위다. 이후 처음 등장하는 옷이 많은 조합을 우선하고 동점이면 반복 횟수를 비교한다.
  while (examples.length < 12 && counts.size < numbers.size) {
    let best: Combination | undefined
    let bestFresh = 0
    let leastRepeats = Infinity
    for (const option of combinations) {
      let fresh = 0
      let repeats = 0
      for (const item of option.items) {
        const count = counts.get(item.id) ?? 0
        if (!count) fresh += item.category === 'accessory' ? 1 : 2
        repeats += count
      }
      if (!fresh || fresh < bestFresh || (fresh === bestFresh && repeats >= leastRepeats)) continue
      best = option
      bestFresh = fresh
      leastRepeats = repeats
      if (!examples.length) break
    }
    if (!best) break
    examples.push({ itemNumbers: best.items.map(item => numbers.get(item.id)!) })
    for (const item of best.items) counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
  }
  return examples
}

export function chatLooksSchema(limit: number, numbers: number[]) {
  return {
    type: 'array', minItems: 0, maxItems: limit,
    items: {
      type: 'object', additionalProperties: false,
      required: ['itemNumbers', 'tip'],
      properties: {
        itemNumbers: { type: 'array', minItems: 1, maxItems: 5, items: { type: 'integer', enum: numbers } },
        tip: { type: 'string' },
      },
    },
  }
}

/** 고정하지 않은 옷 세 개가 겹치고 상의나 하의까지 같으면 비슷한 착장으로 본다. */
function repeatsLook(option: Combination, accepted: Combination[], fixed: string[]) {
  return accepted.some(other => {
    const shared = option.items.filter(item =>
      !fixed.includes(item.id) && other.items.some(x => x.id === item.id))
    return shared.length >= 3 && shared.some(item =>
      item.id === option.items[0].id || item.category === 'bottom' || item.additionalCategories?.includes('bottom'))
  })
}

/** 모델의 옷 번호를 순서와 무관하게 완성 조합과 대조한다. 통과한 결과가 없으면 정산 전에 실패한다. */
export function validateChatLooks(
  value: unknown, limit: number, candidates: Combination[], numbers: Map<string, number>, messages: string[], fixed: string[] = [],
) {
  if (!Array.isArray(value) || !value.length || value.length > limit) throw new Error('Invalid look count')
  const looks: Look[] = []
  const used = new Set<string>()
  const accepted: Combination[] = []
  for (const choice of value) {
    if (!choice || typeof choice !== 'object' || Object.keys(choice).length !== 2) continue
    const ids = choice.itemNumbers
    if (!Array.isArray(ids) || !ids.length || ids.length > 5 ||
        !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) continue
    const outfit = candidates.find(({ items }) =>
      items.length === ids.length && items.every(item => ids.includes(numbers.get(item.id))))
    if (!outfit || !isOutfitTip(choice.tip, outfit.items, messages)) continue
    const key = basePair(outfit, fixed)
    if (used.has(key)) continue
    // 좁은 옷장에서는 유일한 대안을 버리지 않는다. 서버가 모델의 답변에 다른 옷을 끼워 넣지도 않는다.
    if (repeatsLook(outfit, accepted, fixed) && candidates.some(candidate =>
      !used.has(basePair(candidate, fixed)) && !repeatsLook(candidate, accepted, fixed))) continue
    accepted.push(outfit)
    used.add(key)
    looks.push({ candidateId: outfit.id, tip: choice.tip })
  }
  if (!looks.length) throw new Error('No valid conversation looks')
  return looks
}
