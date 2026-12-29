import { createHash } from 'node:crypto'
import { pickStylingAttributes } from '../classification/fashionStyling.js'
import { getObservedRecommendationAttributes } from './recommendation-evidence.js'
import { chatStyle } from './outfit-chat-style.js'
import { isOutfitTip } from './outfit-conversation.js'
import type { OutfitCombination, OutfitRequestPreferences, StyleRuleItem } from './outfit-style-rules.js'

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

/** 운동용 하의와 구두류의 조합은 다른 선택지가 있을 때만 줄인다. 명시한 옷과 후속 연출 요청을 우선한다. */
export function preferOccasionCombinations<T extends Combination>(
  candidates: T[], request?: OutfitRequestPreferences, baseItemId?: string, message = '',
) {
  if (request?.occasion !== 'work' && request?.occasion !== 'date') return candidates
  const relaxed = /플리스|트레이닝|조거|스웨트/
  const formal = /부츠|블러처|더비|로퍼|구두|첼시|모카신|moccasin|boots?|loafers?|derby|blucher/i
  const fixed = new Set([...request.requiredItemIds, ...(request.candidateItemIds ?? []), baseItemId])
  if (relaxed.test(message) && formal.test(message)) return candidates
  // 운동용 하의를 직접 지정하지 않았다면 다른 하의가 충분할 때 그쪽을 먼저 비교한다.
  if (!relaxed.test(message)) {
    const bottoms = new Set<string>()
    const everyday = candidates.filter(({ items }) => {
      const pants = items.find(x => x.category === 'bottom')
      if (!pants) return true
      if (relaxed.test(pants.name + ' ' + pants.subcategory)) return false
      bottoms.add(pants.id)
      return true
    })
    if (bottoms.size >= 3 && !request.candidateItemIds?.length && !request.preferredColorItemIds?.length) return everyday
  }
  const preferred = candidates.filter(({ items }) => {
    const pants = items.find(x => x.category === 'bottom')
    const shoes = items.find(x => x.category === 'shoes')
    if (!pants || !shoes || (fixed.has(pants.id) && fixed.has(shoes.id))) return true
    return !relaxed.test(pants.name + ' ' + pants.subcategory) || !formal.test(shoes.name + ' ' + shoes.subcategory)
  })
  return preferred.length ? preferred : candidates
}

/** 조합의 첫 옷은 이너 또는 원피스다. 겉옷·신발만 바뀐 결과는 같은 착장으로 처리한다. */
export function basePair({ items }: Combination, fixed: string[] = []) {
  const bottom = items.find(item => item.category === 'bottom' || item.additionalCategories?.includes('bottom'))
  // 상하의를 모두 고정한 변경 요청에서는 다른 겉옷도 별개의 대안이다.
  const fixedBase = fixed.includes(items[0].id) && (!bottom || fixed.includes(bottom.id))
  const outer = fixedBase ? items.find(item => item.category === 'outer') : undefined
  return JSON.stringify([items[0].id, bottom?.id, outer?.id])
}

/** 조합 자체의 단서가 없을 때만 겉옷 또는 상의의 신뢰도 높은 주 스타일을 참고한다. */
function exampleDirections(combinations: Combination[]) {
  const observed = new Map<string, string | undefined>()
  return new Map(combinations.map(option => {
    const anchor = option.items.find(item => item.category === 'outer') ?? option.items[0]
    if (!observed.has(anchor.id)) {
      const style = getObservedRecommendationAttributes(anchor) && pickStylingAttributes(anchor.fashionAttributes)
      observed.set(anchor.id, style?.primaryStyle ?? undefined)
    }
    const matched = chatStyle(option.items)
    return [option, { direction: matched?.direction ?? observed.get(anchor.id), matched: Boolean(matched?.direction) }]
  }))
}

/** 보온과 배색을 통과한 예시는 새로운 옷을 많이 포함하는 순으로 압축한다. 모델은 예시 밖의 조합도 만들 수 있다. */
export function chatExamples(combinations: Combination[], numbers: Map<string, number>, occasion?: OutfitRequestPreferences['occasion']) {
  const topKinds = new Set<string>()
  const directions = new Set<string>()
  const styles = occasion === 'date' ? exampleDirections(combinations) : undefined
  const counts = new Map<string, number>()
  const examples = []
  // 첫 예시는 서버 1위다. 데이트 대안 두 개는 분위기와 상의 종류도 바꾸고 이후에는 새 옷과 반복 횟수만 비교한다.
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
      const style = styles?.get(option)
      const kind = option.items[0].subcategory
      if (fresh && occasion && examples.length < 3) {
        if (style?.direction && !directions.has(style.direction)) fresh += style.matched ? 4 : 2
        if (kind && !topKinds.has(kind)) fresh += 2
      }
      if (!fresh || fresh < bestFresh || (fresh === bestFresh && repeats >= leastRepeats)) continue
      best = option
      bestFresh = fresh
      leastRepeats = repeats
      if (!examples.length) break
    }
    if (!best) break
    const direction = styles?.get(best)?.direction
    if (direction) directions.add(direction)
    if (best.items[0].subcategory) topKinds.add(best.items[0].subcategory)
    examples.push({ itemNumbers: best.items.map(item => numbers.get(item.id)!), ...(direction && { direction }) })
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

/** 같은 신발을 지정하지 않았고 같은 착장에 다른 신발을 신을 수 있다면 반복한 후순위 조합을 제외한다. */
function repeatsShoes(option: Combination, accepted: Combination[], candidates: Combination[], fixed: string[]) {
  const shoe = option.items.find(item => item.category === 'shoes')
  if (!shoe || fixed.includes(shoe.id)) return false
  const used = new Set(accepted.flatMap(other => other.items.filter(item => item.category === 'shoes').map(item => item.id)))
  if (!used.has(shoe.id)) return false
  const rest = option.items.filter(item => item !== shoe)
  return candidates.some(({ items }) => items.length === option.items.length &&
    items.some(item => item.category === 'shoes' && !used.has(item.id)) &&
    rest.every(item => items.some(other => item.id === other.id)))
}

/** 기온에 맞는 상체 조합만 번호로 압축한다. 하의·신발과 전체 배색은 모델이 조합하고 서버가 다시 대조한다. */
export function chatLayers(candidates: Combination[], numbers: Map<string, number>) {
  const layers = new Map<string, number[]>()
  for (const { items } of candidates) {
    const ids = items.filter((item, index) => index === 0 || item.category === 'outer' ||
      item.category === 'midlayer' || item.additionalCategories?.some(role => role === 'outer' || role === 'midlayer'))
      .map(item => numbers.get(item.id)!)
    layers.set(ids.join(','), ids)
  }
  return [...layers.values()]
}

/** 모델의 옷 번호를 순서와 무관하게 완성 조합과 대조한다. 통과한 결과가 없으면 정산 전에 실패한다. */
export function validateChatLooks(
  value: unknown, limit: number, candidates: Combination[], numbers: Map<string, number>, messages: string[], fixed: string[] = [],
) {
  if (!Array.isArray(value) || !value.length || value.length > limit) throw new Error('Invalid look count')
  const proposals: { outfit: Combination; tip: string; index: number }[] = []
  const selected: typeof proposals = []
  const used = new Set<string>()
  const accepted: Combination[] = []
  const rejected = { format: 0, numbers: 0, combination: 0, tip: 0, duplicate: 0 }
  for (const [index, choice] of value.entries()) {
    if (!choice || typeof choice !== 'object' || Object.keys(choice).length !== 2) { rejected.format++; continue }
    const ids = choice.itemNumbers
    if (!Array.isArray(ids) || !ids.length || ids.length > 5 ||
        !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) { rejected.numbers++; continue }
    const outfit = candidates.find(({ items }) =>
      items.length === ids.length && items.every(item => ids.includes(numbers.get(item.id))))
    if (!outfit) { rejected.combination++; continue }
    if (typeof choice.tip !== 'string') { rejected.format++; continue }
    const tip = isOutfitTip(choice.tip, outfit.items, messages) ? choice.tip : ''
    if (!tip) rejected.tip++
    proposals.push({ outfit, tip, index })
  }
  // 설명이 유효한 코디부터 중복을 검사하고, 화면에는 모델이 제안한 순서대로 돌려준다.
  proposals.sort((a, b) => Number(Boolean(b.tip)) - Number(Boolean(a.tip)))
  for (const proposal of proposals) {
    const { outfit } = proposal
    const key = basePair(outfit, fixed)
    const sameShoe = !/신발|운동화|스니커즈|로퍼|부츠|더비|구두|슬립온|모카신|샌들/.test(messages.at(-1) ?? '') &&
      repeatsShoes(outfit, accepted, candidates, fixed)
    if (used.has(key) || sameShoe) { rejected.duplicate++; continue }
    // 좁은 옷장에서는 유일한 대안을 버리지 않는다. 서버가 모델의 답변에 다른 옷을 끼워 넣지도 않는다.
    if (repeatsLook(outfit, accepted, fixed) && candidates.some(candidate =>
      !used.has(basePair(candidate, fixed)) && !repeatsLook(candidate, accepted, fixed))) { rejected.duplicate++; continue }
    accepted.push(outfit)
    used.add(key)
    selected.push(proposal)
  }
  const looks = selected.sort((a, b) => a.index - b.index)
    .map(({ outfit, tip }) => ({ candidateId: outfit.id, tip }))
  console.info('[outfit-chat]', { returned: value.length, accepted: looks.length, rejected })
  // 일부 문장만 잘못되면 그 문장만 서버 설명으로 대체한다. 유효한 응답이 전혀 없으면 정산하지 않는다.
  if (!looks.some(look => look.tip)) throw new Error('No valid conversation looks')
  return looks
}
