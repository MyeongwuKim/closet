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
  const seen = new Set<string>()
  const examples = []
  for (const { items } of combinations) {
    if (items.every(item => seen.has(item.id))) continue
    examples.push({ itemNumbers: items.map(item => numbers.get(item.id)!) })
    items.forEach(item => seen.add(item.id))
    if (examples.length === 12) break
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

/** 모델의 옷 번호를 순서와 무관하게 완성 조합과 대조한다. 통과한 결과가 없으면 정산 전에 실패한다. */
export function validateChatLooks(
  value: unknown, limit: number, candidates: Combination[], numbers: Map<string, number>, messages: string[], fixed?: string[],
) {
  if (!Array.isArray(value) || !value.length || value.length > limit) throw new Error('Invalid look count')
  const looks: Look[] = []
  const used = new Set<string>()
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
    used.add(key)
    looks.push({ candidateId: outfit.id, tip: choice.tip })
  }
  if (!looks.length) throw new Error('No valid conversation looks')
  return looks
}
