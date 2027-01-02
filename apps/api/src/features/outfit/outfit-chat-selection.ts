import { createHash } from 'node:crypto'
import { pickStylingAttributes } from '../classification/fashionStyling.js'
import { getObservedRecommendationAttributes } from './recommendation-evidence.js'
import { canVaryAdvice, chatStyle, stylingFocus } from './outfit-chat-style.js'
import { chatCombinationPoint, isOutfitTip, readStylingPoint, outfitPointMaxLength, outfitTipMaxLength, outfitTipPattern, prefersCasualStyle } from './outfit-conversation.js'
import type { OutfitCombination, OutfitRequestPreferences, StyleRuleItem } from './outfit-style-rules.js'

type Combination = OutfitCombination<StyleRuleItem>
type Look = { candidateId: string; tip: string; point?: string; stylingPoint?: string }
export type OutfitSelection = {
  model: string
  candidateId: string
  stylingPoint?: string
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

/** 출근·데이트에서 캐주얼한 옷만 겹친 구성을 표시한다. 사용자가 편한 차림을 원하면 그대로 둔다. */
export function casualOnlyCombinations(
  combinations: Combination[], request?: Pick<OutfitRequestPreferences, 'occasion' | 'comfortPreferred' | 'mood'>, message?: string,
) {
  const casual = new Set<Combination>()
  if (request?.mood === 'street' || request?.comfortPreferred || (request?.occasion !== 'work' && request?.occasion !== 'date') ||
      prefersCasualStyle(message)) return casual

  // 수천 개 조합에서 같은 옷을 반복해서 읽지 않는다. 분석 근거가 적거나 단정한 옷을 섞었으면 감점하지 않는다.
  const levels = new Map<string, number | undefined>()
  for (const option of combinations) {
    let observed = 0
    let relaxed = 0
    let smart = false
    for (const item of option.items) {
      if (item.category === 'accessory') continue
      if (!levels.has(item.id)) levels.set(item.id, getObservedRecommendationAttributes(item)?.formality)
      const level = levels.get(item.id)
      if (level === undefined) continue
      observed++
      if (level <= 0.3) relaxed++
      if (level >= 0.5) smart = true
    }
    if (!smart && observed >= 3 && relaxed >= 2) casual.add(option)
  }
  return casual
}

/** 보온과 배색을 통과한 예시는 새로운 옷을 많이 포함하는 순으로 압축한다. 모델은 예시 밖의 조합도 만들 수 있다. */
export function chatExamples(
  combinations: Combination[], numbers: Map<string, number>, occasion?: OutfitRequestPreferences['occasion'],
  casual?: ReadonlySet<Combination>,
) {
  const kinds = new Set<string>()
  const kindOf = (item: StyleRuleItem) => item.category + ':' + item.subcategory
  const directions = new Set<string>()
  const styles = occasion === 'date' ? exampleDirections(combinations) : undefined
  const counts = new Map<string, number>()
  const examples = []
  // 첫 예시는 서버 1위다. 목적이 있으면 다음 두 예시에서 각 역할의 종류도 바꾸고 이후에는 새 옷과 반복 횟수만 비교한다.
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
        if (occasion && examples.length < 3 && item.category !== 'accessory' &&
            item.subcategory && !kinds.has(kindOf(item))) fresh += 2
        repeats += count
      }
      const style = styles?.get(option)
      if (fresh && occasion && examples.length < 3) {
        if (style?.direction && !directions.has(style.direction)) fresh += style.matched ? 4 : 2
        if (casual?.has(option)) fresh = Math.max(1, fresh - 4)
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
    for (const item of best.items) kinds.add(kindOf(item))
    examples.push({ itemNumbers: best.items.map(item => numbers.get(item.id)!), ...(direction && { direction }) })
    for (const item of best.items) counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
  }
  return examples
}

export const stylingPointSchema = { type: ['string', 'null'], maxLength: 180 }

export function chatLooksSchema(limit: number, numbers: number[], withStyling = false) {
  const look = {
    type: 'object', additionalProperties: false,
    required: ['itemNumbers', 'tip', 'point', ...(withStyling ? ['stylingPoint'] : [])],
    properties: {
      itemNumbers: { type: 'array', minItems: 1, maxItems: 5, items: { type: 'integer', enum: numbers } },
      tip: { type: 'string', pattern: outfitTipPattern.source, maxLength: outfitTipMaxLength },
      point: { anyOf: [
        { type: 'string', pattern: outfitTipPattern.source, maxLength: outfitPointMaxLength },
        { type: 'null' },
      ] },
      ...(withStyling && { stylingPoint: stylingPointSchema }),
    },
  }
  // 후보가 충분할 때만 비교 개수를 지정한다. 조건을 못 맞추는 자리는 옷을 지어내지 않고 비워 둔다.
  return limit > 3
    ? { type: 'array', minItems: limit, maxItems: limit, items: { anyOf: [look, { type: 'null' }] } }
    : { type: 'array', minItems: 0, maxItems: limit, items: look }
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

type Proposal = { outfit: Combination; tip: string; point?: string; index: number; casualOnly: boolean; focus?: string }

/** 색만 다른 같은 종류도 반복으로 본다. 고정 아이템과 액세서리는 비교 대상에서 뺀다. */
function overlap(a: Combination, b: Combination, fixed: string[]) {
  let penalty = 0
  for (const item of a.items) {
    if (item.category === 'accessory' || fixed.includes(item.id)) continue
    const other = b.items.find(x => x.category === item.category && !fixed.includes(x.id))
    if (!other) continue
    if (item.id === other.id) penalty += 5
    else if (item.subcategory && item.subcategory === other.subcategory) penalty += 3
    else if (item.name === other.name) penalty += 2
  }
  return penalty
}

/** 최대 여섯 제안의 부분집합을 비교한다. 수가 같으면 설명 검증, 목적, 종류 중복과 모델 순위 순으로 비교한다. */
function selectLooks(proposals: Proposal[], limit: number, candidates: Combination[], fixed: string[], shoeRequested: boolean) {
  let best: Proposal[] = []
  let bestRank: number[] = []
  function visit(start: number, picked: Proposal[], penalty: number, worst: number) {
    const tips = picked.filter(p => p.tip).length
    const casualCount = picked.filter(p => p.casualOnly).length
    // 조건이 비슷하면 추천 이유가 같은 문장이거나 연출 부위가 겹치는 조합의 우선순위를 낮춘다.
    const focus = picked.flatMap(p => p.focus ? [p.focus] : [])
    const repeatedAdvice = focus.length - new Set(focus).size
    const rank = [picked.length, tips, -casualCount, -(penalty + worst * 2 + repeatedAdvice * 5)]
    const difference = rank.findIndex((value, i) => value !== bestRank[i])
    if (tips && (!best.length || (difference >= 0 && rank[difference] > bestRank[difference]))) {
      bestRank = rank
      best = picked
    }
    if (picked.length === limit) return
    const accepted = picked.map(p => p.outfit)
    const used = new Set(accepted.map(o => basePair(o, fixed)))
    for (let i = start; i < proposals.length; i++) {
      const proposal = proposals[i]
      const { outfit, index } = proposal
      if (used.has(basePair(outfit, fixed))) continue
      if (!shoeRequested && repeatsShoes(outfit, accepted, candidates, fixed)) continue
      if (repeatsLook(outfit, accepted, fixed) && candidates.some(candidate =>
        !used.has(basePair(candidate, fixed)) && !repeatsLook(candidate, accepted, fixed))) continue
      const shared = accepted.map(other => overlap(outfit, other, fixed))
      const addedCost = shared.reduce((sum, n) => sum + n, index)
      visit(i + 1, [...picked, proposal], penalty + addedCost, Math.max(worst, ...shared))
    }
  }
  visit(0, [], 0, 0)
  return best
}

/** 모델의 옷 번호를 순서와 무관하게 완성 조합과 대조한다. 통과한 결과가 없으면 정산 전에 실패한다. */
export function validateChatLooks(
  value: unknown, limit: number, candidates: Combination[], numbers: Map<string, number>, messages: string[], fixed: string[] = [],
  displayLimit = limit, casual?: ReadonlySet<Combination>, hasPrevious = false, stylingBaseId?: string,
) {
  if (!Array.isArray(value) || !value.length || value.length > limit || value.length > 6) throw new Error('Invalid look count')
  const varyAdvice = canVaryAdvice(messages, hasPrevious)
  const proposals: Proposal[] = []
  const fields = new Set(['itemNumbers', 'tip', 'point'])
  if (stylingBaseId) fields.add('stylingPoint')
  const rejected = { format: 0, numbers: 0, combination: 0, tip: 0, duplicate: 0 }
  for (const [index, choice] of value.entries()) {
    if (!choice || typeof choice !== 'object' || Array.isArray(choice) ||
        Object.keys(choice).some(key => !fields.has(key))) { rejected.format++; continue }
    const ids = choice.itemNumbers
    if (!Array.isArray(ids) || !ids.length || ids.length > 5 ||
        !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) { rejected.numbers++; continue }
    const outfit = candidates.find(({ items }) =>
      items.length === ids.length && items.every(item => ids.includes(numbers.get(item.id))))
    if (!outfit) { rejected.combination++; continue }
    if (typeof choice.tip !== 'string') { rejected.format++; continue }
    const tip = isOutfitTip(choice.tip, outfit.items, messages) ? choice.tip : ''
    if (!tip) rejected.tip++
    const focus = varyAdvice && tip ? stylingFocus(tip) ?? tip : undefined
    // 부가 설명이 틀려도 검증한 코디와 추천 이유는 유지하고 재호출하지 않는다.
    const point = chatCombinationPoint(outfit.items, tip, choice.point, messages)
    proposals.push({ outfit, tip, point, index, focus, casualOnly: casual?.has(outfit) ?? false })
  }
  // 설명이 유효한 코디부터 중복을 검사하고, 화면에는 모델이 제안한 순서대로 돌려준다.
  proposals.sort((a, b) => Number(Boolean(b.tip)) - Number(Boolean(a.tip)))
  const shoeRequested = /신발|운동화|스니커즈|로퍼|부츠|더비|구두|슬립온|모카신|샌들/.test(messages.at(-1) ?? '')
  const selected = selectLooks(proposals, displayLimit, candidates, fixed, shoeRequested)
  rejected.duplicate = Math.min(proposals.length, displayLimit) - selected.length
  // 최종 채택된 조합만 검증한다. 정렬이 바뀌어도 모델의 원래 칸에서 설명을 읽는다.
  const seen = new Set<string>()
  const looks = selected.sort((a, b) => a.index - b.index)
    .map(({ outfit, tip, point, index }) => {
      const look: Look = { candidateId: outfit.id, tip, ...(point && { point }) }
      if (stylingBaseId) {
        const text = readStylingPoint(value[index].stylingPoint, outfit.items, stylingBaseId)
        const key = text?.replace(/[ ,·.]/g, '')
        if (text && key && !seen.has(key) && !messages.some(line => line.length >= 6 && text.includes(line))) {
          seen.add(key)
          look.stylingPoint = text
        }
      }
      return look
    })
  console.info('[outfit-chat]', { returned: value.length, accepted: looks.length, rejected })
  // 일부 문장만 잘못되면 그 문장만 서버 설명으로 대체한다. 유효한 응답이 전혀 없으면 정산하지 않는다.
  if (!looks.some(look => look.tip)) throw new Error('No valid conversation looks')
  return looks
}
