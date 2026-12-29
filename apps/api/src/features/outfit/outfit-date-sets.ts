import { chatStyle } from './outfit-chat-style.js'
import type { OutfitCombination, StyleRuleItem } from './outfit-style-rules.js'

type Combination = OutfitCombination<StyleRuleItem>

/** 날짜와 목적 외에 자유 문장으로 지정한 옷·장소·취향은 기존 자유 조합 경로에서 해석한다. */
export function isOpenDateRequest(messages: string[]) {
  if (messages.length !== 1) return false
  const text = messages[0].replace(/[\s.!?~]+/gu, '')
  return text.includes('데이트') && !text.replace(/오늘|내일|데이트|입을|입기|좋은|어울리는|룩|코디|옷차림|스타일|좀|추천|만들어|짜줘|골라|보여|해줘|해주셈|해주세요|주세요|주셈|줘|에|를|을|로|할|때/g, '')
}

function parts({ items }: Combination) {
  const byRole = (role: StyleRuleItem['category']) => items.find(i => i.category === role) ?? items.find(i => role && i.additionalCategories?.includes(role))
  return { top: items[0], bottom: byRole('bottom'), outer: byRole('outer'), shoes: byRole('shoes') }
}

function label(item?: StyleRuleItem) {
  return item ? item.name + ' ' + (item.subcategory ?? '') : ''
}

/** 한 벌씩 따로 선택한 뒤 바꾸면 연출법과 옷이 달라진다. 먼저 유효한 세 벌을 묶어 모델이 그대로 선택하게 한다. */
export function dateSets(candidates: Combination[]) {
  const options = candidates.map(outfit => {
    const roles = parts(outfit)
    return {
      outfit, ...roles,
      relaxed: /플리스|트레이닝|조거|스웨트/.test(label(roles.bottom)),
      hoodie: /후디|후드/.test(label(roles.top)),
      sneakers: /스니커즈|운동화|슬립온/.test(label(roles.shoes)),
      direction: chatStyle(outfit.items)?.direction,
    }
  })
  const smart = options.filter(o => !o.relaxed)
  const pool = new Set(smart.map(o => o.bottom?.id)).size >= 3
    ? smart : options.filter(o => !o.relaxed || o.sneakers)
  if (pool.length < 3) return []
  const casual = pool.filter(o => o.sneakers && /데님|청바지/.test(label(o.bottom)))
  const sporty = pool.filter(o => o.sneakers)
  const starts = casual.length ? casual : sporty.length ? sporty : pool
  const results: Combination[][] = []
  const roles = ['shoes', 'bottom', 'top', 'outer'] as const
  const shoeCount = new Set(pool.flatMap(o => o.shoes ? [o.shoes.id] : [])).size
  const used = new Map<string, number>()
  const usedStarts = new Set<string>()
  // 최대 열두 벌만 전달한다. 다음 묶음에서는 이미 제안한 옷과 같은 상하의를 덜 쓴다.
  for (let index = 0; index < 4; index++) {
    const chosen: typeof pool = []
    while (chosen.length < 3) {
      let best: typeof pool[number] | undefined
      let bestScore = -Infinity
      for (const option of chosen.length ? pool : starts) {
        if (!chosen.length && usedStarts.has(option.outfit.id)) continue
        if (chosen.some(o => o.top.id === option.top.id && o.bottom?.id === option.bottom?.id)) continue
        const fresh = (role: typeof roles[number]) => option[role] && !chosen.some(o => o[role]?.id === option[role]?.id)
        if (chosen.length < shoeCount && !fresh('shoes')) continue
        if (chosen.length && option.outfit.items.some(item =>
          item.category === 'accessory' && chosen.some(o => o.outfit.items.includes(item)))) continue
        const variety = (fresh('top') ? 16 : 0) + (fresh('bottom') ? 16 : 0) + (fresh('outer') ? 4 : 0)
          + (option.direction && !chosen.some(o => o.direction === option.direction) ? 2 : 0)
          + (chosen.some(o => o.top.subcategory === option.top.subcategory) ? 0 : 3)
          + (option.hoodie && option.sneakers ? 2 : 0)
          - (option.hoodie && (!option.sneakers || /후드|후디/.test(label(option.outer))) ? 3 : 0)
        const repeats = option.outfit.items.reduce((sum, item) => sum + (used.get(item.id) ?? 0), 0)
        const score = variety - repeats
        if (score > bestScore) { best = option; bestScore = score }
      }
      if (!best) break
      chosen.push(best)
    }
    if (!chosen.length) break
    usedStarts.add(chosen[0].outfit.id)
    if (chosen.length !== 3) continue
    const set = chosen.map(o => o.outfit)
    results.push(set)
    for (const { items } of set) {
      for (const item of items) used.set(item.id, (used.get(item.id) ?? 0) + 1)
    }
  }
  // 서로 다른 상의 종류를 섞을 수 있을 때만 한 종류로 채운 묶음을 제외한다.
  const varied = results.filter(set => new Set(set.map(o => o.items[0].subcategory).filter(Boolean)).size > 1)
  return varied.length ? varied : results
}

export function dateSetSchema(count: number) {
  return {
    setNumber: { type: 'integer', enum: Array.from({ length: count + 1 }, (_, i) => i) },
    tips: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' } },
  }
}
