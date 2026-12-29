import { getChatColor, getColorMatchEvidence } from './outfit-color-rules.js'
import { getObservedRecommendationAttributes } from './recommendation-evidence.js'
import type { OutfitRequestPreferences, StyleRuleItem } from './outfit-style-rules.js'

/** 옷장 이름과 세부 종류에서 확인되는 조합만 예시 방향과 설명에 함께 쓴다. */
export function chatStyle(items: StyleRuleItem[]) {
  const text = (category: StyleRuleItem['category']) => {
    const item = items.find(entry => entry.category === category)
    return item ? item.name + ' ' + (item.subcategory ?? '') : ''
  }
  const top = text('top')
  const bottom = text('bottom')
  const outer = text('outer')
  const shoes = text('shoes')
  const denim = /데님|청바지/.test(bottom)
  const sneakers = /운동화|스니커즈/.test(shoes)
  const slacks = bottom.includes('슬랙스')
  const coat = outer.includes('코트')
  if (denim && sneakers) return {
    direction: 'casual',
    reason: coat
      ? '코트에 데님과 스니커즈를 맞춰서 차려입은 느낌을 덜었어요.'
      : '데님에 스니커즈를 맞춰서 가볍게 입기 좋은 조합이에요.',
  }
  if (slacks && /레더|가죽/.test(outer) && /재킷|자켓/.test(outer)) return {
    direction: 'leather_accent',
    reason: '레더 재킷이 눈에 띄도록 하의는 단정한 슬랙스로 골랐어요.',
  }
  if (coat && /치노/.test(bottom)) return {
    direction: 'smart_casual',
    reason: /모카신|moccasin/i.test(shoes)
      ? '코트로 단정함을 살리고 치노 팬츠와 모카신으로 격식을 살짝 덜었어요.'
      : '치노 팬츠를 받쳐 입으면 코트가 너무 격식 있어 보이지 않아요.',
  }
  if (slacks && sneakers) return {
    direction: 'smart_casual',
    reason: '슬랙스의 단정한 느낌은 남기고 스니커즈로 좀 더 편하게 풀었어요.',
  }
  if (slacks && coat) return {
    direction: 'classic', reason: '코트와 슬랙스가 모두 단정해서 조금 차려입고 싶은 날에 잘 어울려요.',
  }
  if (/초어|워크/.test(outer) && /재킷|자켓/.test(outer) && /구두|블러처|로퍼/.test(shoes)) return {
    direction: 'workwear',
    reason: '편하게 걸치는 워크 재킷에 구두를 신으면 차림이 한결 단정해 보여요.',
  }
  if (denim && /셔츠/.test(top) && !/티\s*셔츠|스웨트\s*셔츠/.test(top)) return {
    direction: 'smart_casual', reason: '셔츠에 데님을 맞춰서 단정하면서도 너무 차려입은 느낌이 들지 않아요.',
  }
  if (denim && /재킷|자켓/.test(outer) && /부츠/.test(shoes)) return {
    reason: '데님에 재킷을 걸쳐 단정하게 잡고, 부츠로 바짓단에 무게감을 줬어요.',
  }
  return undefined
}

// 후드를 꺼내는 동작을 상의 밑단을 빼는 동작과 구별한다.
const focusPatterns = [
  ['hood', /후드.*(?:꺼내|빼|펼|밖|목선|목둘레)/],
  ['hem', /바짓단|발목|발등|신발\s*위|부츠\s*입구|(?:데님|슬랙스|치노|팬츠|하의|바지).{0,5}밑단/],
  ['waist', /앞자락|허리선|넣어|넣으면|넣고|빼서|(?:니트|상의|셔츠|긴팔)(?:의)?\s*밑단/],
  ['opening', /열어|열면|열고|여미|잠그|잠가|풀어\s*입|드러내/],
  ['sleeve', /소매|손목|걷어/],
  ['neck', /브이넥|목선|깃|칼라|카라|목둘레/],
] as const

/** 한 문장에 조언이 여럿이면 먼저 언급한 부분을 기준으로 삼는다. */
export function stylingFocus(tip: string) {
  const matches = focusPatterns.map(([key, pattern]) => ({ key, index: tip.search(pattern) }))
    .filter(match => match.index >= 0).sort((a, b) => a.index - b.index)
  return matches[0]?.key
}

/** 구체적인 질문, 금지한 연출법 또는 이전 코디에 대한 답변은 보존한다. */
export function canVaryAdvice(messages: string[], hasPrevious: boolean) {
  if (hasPrevious || messages.length !== 1) return false
  const message = messages[0].replace(/\s/g, '')
  return /추천|만들|짜줘|골라|코디|룩/.test(message) &&
    !/[?？]|어때|어떻|왜|뭐|말고|말아|싫|제외|그대로|유지|않|지마|넣|빼|여미|열어|잠그|잠가|걷어|접어|벗|소매|밑단|기장|허리선/.test(message)
}

// 분석에 명시된 여밈만 읽는다. 점퍼라는 이름만으로 지퍼 여부를 추정하지 않는다.
export function frontOpeningStyle(item: StyleRuleItem) {
  const attrs = item.fashionAttributes
  return attrs && typeof attrs === 'object' && 'frontOpeningStyle' in attrs &&
    typeof attrs.frontOpeningStyle === 'string' ? attrs.frontOpeningStyle : undefined
}

/** 연출 동작만으로 고른 이유가 드러나지 않을 때, 선택한 옷에서 목적과 연결되는 근거를 하나만 짚는다. */
export function chatPairReason(items: StyleRuleItem[], request: OutfitRequestPreferences) {
  const [top, pants, layer] = items
  if (top.category !== 'top' || pants?.category !== 'bottom' || layer?.category !== 'outer') return
  const footwear = items.find(item => item.category === 'shoes')
  const shoes = footwear?.subcategory
  const bottom = pants.subcategory
  const outer = layer.subcategory
  const work = request.occasion === 'work'
  const roomier = (item: StyleRuleItem) =>
    ['relaxed', 'oversized'].includes(getObservedRecommendationAttributes(item)?.silhouette ?? '')

  if (work && request.comfortPreferred) {
    if (roomier(pants) && bottom === '와이드 팬츠' && outer === '재킷') {
      return '통이 넓은 와이드 팬츠로 여유를 주고 재킷으로 단정함을 살린 출근룩이에요.'
    }
    if (roomier(pants) && bottom === '치노 팬츠' && outer === '코트') {
      return '출근길엔 코트로 격식을 갖추고, 바지는 여유 있는 치노 팬츠로 골라 딱딱한 느낌을 덜었어요.'
    }
    if (roomier(pants) && shoes === '로퍼' && /팬츠|데님|슬랙스|바지/.test(bottom ?? '')) {
      return bottom === '슬랙스'
        ? '슬랙스는 통이 여유로운 걸로 고르고, 로퍼로 출근에 필요한 격식을 갖췄어요.'
        : '여유 있는 하의로 활동적인 느낌을 살리고 로퍼로 출근에 필요한 격식을 갖췄어요.'
    }
    if (shoes === '스니커즈' && outer === '재킷') return '출근길에 스니커즈를 신어도 재킷을 걸치면 덜 캐주얼해 보여요.'
    if (roomier(top) && (shoes === '구두' || shoes === '로퍼')) {
      return '상의는 품이 넉넉한 걸로 고르고, 겉옷을 벗어도 차려입은 느낌이 남도록 신발에 힘을 줬어요.'
    }
  }
  if (work && bottom === '데님' && shoes === '부츠' && top.subcategory === '후드') {
    return '후드와 데님으로 편하게 입되 부츠로 무게를 더해 캐주얼한 출근룩으로 골랐어요.'
  }
  if (request.occasion === 'date' && roomier(top) && outer === '재킷' && top.subcategory === '니트') {
    return '품이 넉넉한 니트로 재킷의 딱딱한 느낌을 덜어 편안한 데이트룩으로 골랐어요.'
  }
  if (top.subcategory === '후드' && outer === '코트' && bottom === '치노 팬츠') {
    return '치노 팬츠는 코트와 입으면 가볍고, 후드와 입으면 한결 단정해 보여요.'
  }
  if (bottom === '슬랙스' && outer === '패딩' && top.subcategory === '니트') {
    return '밖에서는 패딩으로 보온을 챙기고, 실내에서는 니트와 슬랙스만으로도 차려입은 느낌이 나요.'
  }
  if (work && bottom === '슬랙스' && shoes === '구두' && top.subcategory === '니트' && /브이\s*넥/.test(top.name)) {
    return '슬랙스와 구두로 격식을 갖추고, 목이 트인 브이넥 니트로 딱딱함을 덜었어요.'
  }
  if (work && shoes === '로퍼' && bottom === '데님') return '데님에 로퍼를 신으면 겉옷을 벗어도 출근 차림에 어울려요.'
  if (work && shoes === '스니커즈' && roomier(top)) {
    return '품이 넉넉한 상의에 스니커즈를 맞춰 겉옷을 벗으면 한결 가볍게 보이도록 골랐어요.'
  }
  if (bottom === '와이드 팬츠' && roomier(pants) && getObservedRecommendationAttributes(top)?.silhouette === 'regular') {
    return '상의는 기본 핏으로 골라 와이드 팬츠의 넓은 폭이 더 잘 보여요.'
  }
  if (outer === '재킷' && top.subcategory === '니트') {
    return '재킷의 각진 느낌을 니트로 부드럽게 풀었어요.'
  }
  return chatStyle(items)?.reason
}

// 등록 상품명과 자유 입력을 문장에 그대로 옮기지 않는다.
const garmentLabels = {
  top: ['상의', '니트', '셔츠', '맨투맨', '후드', '가디건', '티셔츠', '블라우스', '풀오버'],
  bottom: ['하의', '슬랙스', '데님', '치노 팬츠', '팬츠', '와이드 팬츠', '스커트', '조거 팬츠'],
  outer: ['겉옷', '코트', '재킷', '점퍼', '패딩', '가디건', '블레이저', '바람막이'],
  dress: ['원피스'],
  midlayer: ['중간 옷', '니트', '셔츠', '가디건', '조끼'],
  shoes: ['신발', '스니커즈', '운동화', '로퍼', '부츠', '구두', '모카신', '샌들'],
}

function coloredGarment(item: StyleRuleItem) {
  const color = getChatColor(item)
  if (!color || !item.category || item.category === 'accessory' || item.category === 'other') return
  const names = garmentLabels[item.category]
  const type = item.subcategory?.replace('자켓', '재킷') ?? ''
  const name = names.includes(type) ? type : names[0]
  return { ...color, item, label: color.name + ' ' + name, final: (name.charCodeAt(name.length - 1) - 44032) % 28 !== 0 }
}

function middleLayer(items: StyleRuleItem[]) {
  return items.find(item => item.category === 'midlayer' ||
    (item.additionalCategories?.includes('midlayer') && item !== items[0] && item.category !== 'outer'))
}

/** 고정 옷이나 겉옷을 중심으로 실제로 비교할 수 있는 두 색과 그 효과를 고른다. */
export function chatColorReason(items: StyleRuleItem[], anchors: readonly string[] = [], used = new Set<string>()) {
  const hidden = items[0]?.category === 'top' && middleLayer(items) ? items[0] : undefined
  const clothes = items.filter(item => item !== hidden).flatMap(item => coloredGarment(item) ?? [])
  if (clothes.length < 2) return
  const base = anchors.map(id => clothes.find(x => x.item.id === id)).find(Boolean)
    ?? clothes.find(x => x.item.category === 'outer') ?? clothes[0]
  const jeans = clothes.find(x => x.item.subcategory === '데님')
  const shoes = clothes.find(x => x.item.subcategory === '스니커즈')
  if (base.item.subcategory === '코트' && jeans && shoes &&
      shoes.lightness - jeans.lightness >= 0.15 && jeans.lightness - base.lightness >= 0.15) {
    return `${base.label}와 ${shoes.label} 사이에 중간 톤의 ${jeans.label}을 넣어 신발만 튀지 않게 했어요.`
  }
  const options = clothes.filter(x => x !== base).map(other => {
    const [light, dark] = other.lightness > base.lightness ? [other, base] : [base, other]
    const gap = light.lightness - dark.lightness
    const pair = base.label + (base.final ? '과 ' : '와 ') + other.label
    const relation = getColorMatchEvidence([base.item], other.item).relation
    const accent = relation === 'accent' ? other
      : getColorMatchEvidence([other.item], base.item).relation === 'accent' ? base : null
    const priority = Number(other.item.category !== 'shoes') + Number(other.name !== base.name) + Number(other.item.category === 'midlayer')
    if (accent) {
      const support = accent === other ? base : other
      return { key: 'accent', priority: priority + 2, text: `${support.label} 덕분에 ${accent.label}의 선명한 색이 더 또렷하게 보여요.` }
    }
    if (other.item.category === 'shoes' && base.name === other.name) {
      return { key: 'shoes', priority, text: `${base.label}부터 ${other.label}까지 같은 색을 반복해 위아래가 하나로 이어져 보여요.` }
    }
    if (relation === 'tone-on-tone' || (base.name === other.name && gap >= 0.08)) {
      return { key: 'tone', priority, text: `${pair}의 톤을 조금 달리해 한 계열로 입어도 두 옷의 경계가 또렷해요.` }
    }
    if (gap >= 0.2) {
      const inner = light.item.category === 'top' && dark.item.category === 'outer'
      const object = light.label + (light.final ? '을' : '를')
      if (inner && used.has('inner')) {
        return { key: 'layers', priority, text: `${pair}의 밝기 차이 덕분에 겹쳐 입어도 두 옷이 또렷이 구분돼요.` }
      }
      return {
        key: inner ? 'inner' : 'contrast', priority: priority + 1,
        text: inner
          ? `${dark.label} 안에 밝은 ${object} 받쳐 얼굴 쪽으로 시선이 가게 했어요.`
          : `${dark.label}에 ${object} 더해 전체가 무거워 보이지 않아요.`,
      }
    }
    if (base.name === other.name) {
      return { key: 'same', priority, text: `${pair}의 색을 맞춰 두 옷이 한 벌처럼 이어져 보여요.` }
    }
    if (gap < 0.14) {
      return { key: 'soft', priority, text: `${pair}의 밝기가 비슷해 색이 달라도 어느 한쪽만 튀지 않아요.` }
    }
    return { key: 'step', priority, text: `${dark.label}에서 ${light.label}까지 한 단계 밝아져 두 색이 부드럽게 이어져요.` }
  })
  // 비슷한 색 관계가 반복될 때는 다른 옷의 배색도 비교하되 중심 옷을 유지한다.
  const rank = (x: typeof options[number]) => x.priority - (used.has(x.key) ? 4 : 0)
  const choice = options.sort((a, b) => rank(b) - rank(a))[0]
  used.add(choice.key)
  return choice.text
}

/** 요약에서 이미 설명한 두 옷은 건너뛰고 다른 조합에서 확인되는 효과를 한 가지 고른다. */
export function chatCombinationPoint(items: StyleRuleItem[], summary: string) {
  const outer = items.find(item => item.category === 'outer')
  const bottom = items.find(item => item.category === 'bottom')
  const shoes = items.find(item => item.category === 'shoes')
  const inner = middleLayer(items) ?? items.find(item => item.category === 'top')
  const mentioned = (item: StyleRuleItem) => Boolean(item.subcategory && summary.includes(item.subcategory.replace('자켓', '재킷')))

  if (outer && bottom && !(mentioned(outer) && mentioned(bottom))) {
    if (outer.subcategory === '패딩' && bottom.subcategory === '슬랙스') {
      return '패딩에 슬랙스를 받쳐 입으면 편안한 차림에도 단정한 느낌이 남아요.'
    }
    const style = chatStyle([outer, bottom])
    if (style && !summary.includes(style.reason)) return style.reason
  }
  if (bottom && shoes && !(mentioned(bottom) && mentioned(shoes))) {
    const style = chatStyle([bottom, shoes])
    if (style && !summary.includes(style.reason)) return style.reason
  }
  // 요약과 다른 두 벌의 색을 모두 비교할 수 있을 때만 배색을 덧붙인다.
  for (const [first, second] of [[bottom, shoes], [outer, inner], [outer, bottom]]) {
    if (!first || !second || (mentioned(first) && mentioned(second))) continue
    const left = coloredGarment(first)
    const right = coloredGarment(second)
    if (!left || !right || (summary.includes(left.label) && summary.includes(right.label))) continue
    if (first === bottom && second === shoes && /팬츠|바지|데님|슬랙스/.test(first.subcategory ?? '') &&
      Math.abs(left.lightness - right.lightness) < 0.12) {
      return `${left.label}${left.final ? '과' : '와'} ${right.label}의 밝기가 비슷해 바짓단부터 발끝까지 색이 자연스럽게 이어져요.`
    }
    const point = chatColorReason([first, second])
    if (point && !summary.includes(point)) return point
  }
}

/** 소매나 밑단을 다루는 조언과 옷을 고른 근거를 구분한다. */
export function isWearingAdvice(tip: string) {
  return /보세요|주세요|하세요|봐요|두세요|입으세요|앞자락|(?:소매|밑단|바짓단|목선).{0,14}(?:접|걷|넣|맞추|정리|꺼내|보이|드러)|(?:앞|겉옷|코트|재킷)을?\s*(?:열|잠|여미)/.test(tip)
}

/** 새 조합에서는 스타일의 이유와 배색 효과를 묶고, 직접 물어본 착용법은 그대로 답한다. */
export function chatExplanation(
  items: StyleRuleItem[], tip: string, request: OutfitRequestPreferences | undefined, message: string,
  anchors: readonly string[], used: Set<string>, fallback: string,
) {
  const advice = isWearingAdvice(tip)
  const question = /어때|어떻|어울릴까|보여[?？]?$|괜찮|어울려[?？]?$|왜|입는\s*법|연출법|소매|밑단|넣어|넣지|그대로/.test(message)
  const wantsReason = /왜|이유|근거|배색|컬러|색|추천|만들|골라|짜줘/.test(message)
  if (tip && question && (!wantsReason || /넣지|지 마|소매|밑단|연출법/.test(message))) return { summary: tip }
  const weak = !tip || advice || /단정한 인상을 줘요|매치했어요|조합이에요|어우러져요|조합해.{0,20}골랐어요/.test(tip)
  const occasion = request?.occasion
  // 편안함을 요청했는데 격식만 설명한 경우에는 관찰된 핏 등 구체적인 선택 근거를 우선한다.
  const missingComfort = request?.comfortPreferred && !/편안|편하|편한|활동|가볍|가벼|넉넉|여유\s*있/.test(tip)
  const evidence = request && (weak || missingComfort) ? chatPairReason(items, request) : undefined
  const why = evidence ?? (weak ? chatStyle(items)?.reason : tip)
  const palette = chatColorReason(items, anchors, used)
  const intent = occasion === 'date' ? '데이트룩' : occasion === 'work' || /출근/.test(message) ? '출근룩'
    : occasion === 'weekend' ? '주말룩' : undefined
  const lead = why ?? (fallback || (intent && palette ? `${intent}으로 이 조합을 골랐어요.` : undefined))
  if (lead && palette) return { summary: lead + (/[.?]$/.test(lead) ? ' ' : '. ') + palette, palette }
  return { summary: lead || palette || fallback, palette }
}
