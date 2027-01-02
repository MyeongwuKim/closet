import { getAccessoryRole } from '@closet/types/outfit-items'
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
      ? '코트도 데님에 스니커즈를 신으면 차려입은 느낌이 덜해요.'
      : '데님에 스니커즈면 가볍게 나가기 좋아요.',
  }
  if (slacks && /레더|가죽/.test(outer) && /재킷|자켓/.test(outer)) return {
    direction: 'leather_accent',
    reason: '레더 재킷은 슬랙스랑 입으면 한결 차분해 보여요.',
  }
  if (coat && /치노/.test(bottom)) return {
    direction: 'smart_casual',
    reason: /모카신|moccasin/i.test(shoes)
      ? '치노 팬츠에 모카신을 신으면 코트도 덜 딱딱해 보여요.'
      : '코트에 치노 팬츠를 입으면 한결 편해 보여요.',
  }
  if (slacks && sneakers) return {
    direction: 'smart_casual',
    reason: '슬랙스에 스니커즈를 신으면 정장 같은 느낌이 덜해요.',
  }
  if (slacks && coat) return {
    direction: 'classic', reason: '조금 차려입고 싶은 날엔 코트에 슬랙스가 잘 어울려요.',
  }
  if (/초어|워크/.test(outer) && /재킷|자켓/.test(outer) && /구두|블러처|로퍼/.test(shoes)) return {
    direction: 'workwear',
    reason: '편하게 걸치는 워크 재킷에 구두를 신으면 차림이 한결 단정해 보여요.',
  }
  if (denim && /셔츠/.test(top) && !/티\s*셔츠|스웨트\s*셔츠/.test(top)) return {
    direction: 'smart_casual', reason: '셔츠에 데님이면 깔끔하면서도 너무 차려입은 티는 안 나요.',
  }
  if (denim && /재킷|자켓/.test(outer) && /부츠/.test(shoes)) return {
    reason: '데님에 부츠를 신으면 재킷도 좀 더 캐주얼해 보여요.',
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
  if (request.mood === 'street' && top?.category === 'top' && pants?.category === 'bottom') {
    if (top.subcategory === '후드' && pants.subcategory === '카고 팬츠') {
      return '후드에 카고 팬츠를 입으면 운동복 느낌은 덜하고 스트릿 룩에 더 가까워져요.'
    }
    if (pants.subcategory === '와이드 데님' && items.some(item => item.category === 'shoes' && item.subcategory === '스니커즈')) {
      return '와이드 데님의 넉넉한 바지통과 스니커즈의 스포티한 느낌이 스트릿 룩에 잘 맞아요.'
    }
  }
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
      return '통이 넉넉한 와이드 팬츠도 재킷이랑 입으면 출근하기에 충분히 단정해요.'
    }
    if (roomier(pants) && bottom === '치노 팬츠' && outer === '코트') {
      return '출근할 때 코트에 여유 있는 치노 팬츠를 입으면 한결 편해 보여요.'
    }
    if (roomier(pants) && shoes === '로퍼' && /팬츠|데님|슬랙스|바지/.test(bottom ?? '')) {
      return bottom === '슬랙스'
        ? '통이 넉넉한 슬랙스에 로퍼를 신으면 출근 차림으로도 말끔해요.'
        : '출근할 땐 통이 넓은 바지에 로퍼만 신어도 꽤 단정해 보여요.'
    }
    if (shoes === '스니커즈' && outer === '재킷') return '출근길에 스니커즈를 신어도 재킷을 걸치면 덜 캐주얼해 보여요.'
    if (roomier(top) && (shoes === '구두' || shoes === '로퍼')) {
      return `넉넉한 상의에 ${shoes}를 신으면 사무실에서 겉옷을 벗어도 말끔해요.`
    }
  }
  if (work && bottom === '데님' && shoes === '부츠' && top.subcategory === '후드') {
    return '후드에 데님 입고 출근하는 날엔 부츠를 신으면 좀 더 말끔해 보여요.'
  }
  if (request.occasion === 'date' && roomier(top) && outer === '재킷' && top.subcategory === '니트') {
    return '데이트할 땐 재킷 안에 넉넉한 니트를 입으면 한결 편해 보여요.'
  }
  if (top.subcategory === '후드' && outer === '코트' && bottom === '치노 팬츠') {
    return '후드에 치노 팬츠를 입으면 코트를 벗어도 꽤 단정해요.'
  }
  if (bottom === '슬랙스' && outer === '패딩' && top.subcategory === '니트') {
    return '실내에서 패딩을 벗어도 니트와 슬랙스만으로 충분히 단정해 보여요.'
  }
  if (work && bottom === '슬랙스' && shoes === '구두' && top.subcategory === '니트' && /브이\s*넥/.test(top.name)) {
    return '슬랙스에 구두를 신어도 브이넥 니트 덕에 덜 딱딱해 보여요.'
  }
  if (work && shoes === '로퍼' && bottom === '데님') return '데님에 로퍼를 신으면 겉옷을 벗어도 출근 차림에 어울려요.'
  if (work && shoes === '스니커즈' && roomier(top)) {
    return '넉넉한 상의에 스니커즈면 편하게 출근하기 좋은 차림이에요.'
  }
  if (bottom === '와이드 팬츠' && roomier(pants) && getObservedRecommendationAttributes(top)?.silhouette === 'regular') {
    return '상의가 너무 크지 않아서 와이드 팬츠의 넓은 통이 더 잘 보여요.'
  }
  if (outer === '재킷' && top.subcategory === '니트') {
    return '재킷 안에 니트를 입으면 인상이 한결 부드러워 보여요.'
  }
  return chatStyle(items)?.reason
}

// 등록 상품명과 자유 입력을 문장에 그대로 옮기지 않는다.
const garmentLabels = {
  top: ['상의', '니트', '셔츠', '맨투맨', '후드', '가디건', '티셔츠', '블라우스', '풀오버'],
  bottom: ['하의', '슬랙스', '데님', '치노 팬츠', '팬츠', '와이드 팬츠', '스커트', '조거 팬츠', '카고 팬츠', '와이드 데님', '청바지', '치노', '반바지'],
  outer: ['겉옷', '코트', '재킷', '점퍼', '패딩', '가디건', '블레이저', '바람막이', '파카', '더플코트', '트렌치코트', '피코트'],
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
  return { ...color, item, kind: name, label: color.name + ' ' + name, final: (name.charCodeAt(name.length - 1) - 44032) % 28 !== 0 }
}

function middleLayer(items: StyleRuleItem[]) {
  return items.find(item => item.category === 'midlayer' ||
    (item.additionalCategories?.includes('midlayer') && item !== items[0] && item.category !== 'outer'))
}

/** 소품 색이 실제 옷에서 반복되거나 전체 구성의 유일한 포인트일 때만 설명한다. */
export function accessoryColorReason(items: StyleRuleItem[], anchors: readonly string[] = []) {
  const accessory = items.find(item => item.category === 'accessory' || item.category === 'other')
  if (!accessory) return
  const color = getChatColor(accessory)
  if (!color) return
  const role = getAccessoryRole(accessory)
  if (!role) return
  const type = accessory.subcategory?.trim() ?? ''
  const kind = /^(?:비니|볼캡|모자|버킷햇|안경|선글라스|가방|크로스백|백팩|숄더백|토트백|벨트|머플러|목도리|스카프|장갑)$/.test(type)
    ? type : role === 'bag' ? '가방' : '소품'
  const others = items.filter(item => item !== accessory)
  const visible = others.filter(item => item !== items[0] || item.category !== 'top' || !middleLayer(items))
    .flatMap(item => coloredGarment(item) ?? [])
  if (!visible.length) return
  const base = visible.find(piece => anchors.includes(piece.item.id)) ?? visible.find(piece => piece.item.category === 'outer') ?? visible[0]
  if (getColorMatchEvidence(others, accessory).relation === 'accent') {
    return { accent: true, text: `${base.label}${base.final ? '이' : '가'} 차분해서 ${color.name} ${kind} 하나로도 포인트가 돼요.` }
  }
  const match = visible.find(piece => piece.name === color.name && Math.abs(piece.lightness - color.lightness) < 0.08 &&
    (!anchors.length || anchors.includes(accessory.id) || anchors.includes(piece.item.id)))
  if (match) {
    const pair = `${match.kind}${match.final ? '과' : '와'} ${kind}`
    const accent = visible.find(piece => getColorMatchEvidence(items.filter(item => item !== piece.item), piece.item).relation === 'accent')
    return { accent: false, text: accent
      ? `${pair} 모두 ${color.name} 계열이라 ${accent.label}${accent.final ? '이' : '가'} 더 또렷하게 보여요.`
      : `${pair} 모두 ${color.name} 계열이라 함께 입었을 때 색이 자연스럽게 이어져요.` }
  }
}

/** 고정 옷이나 겉옷을 중심으로 실제로 비교할 수 있는 두 색과 그 효과를 고른다. */
export function chatColorReason(items: StyleRuleItem[], anchors: readonly string[] = [], used = new Set<string>()) {
  const accessory = accessoryColorReason(items, anchors)?.text
  if (accessory && !used.has(accessory)) {
    used.add(accessory)
    return accessory
  }
  const hidden = items[0]?.category === 'top' && middleLayer(items) ? items[0] : undefined
  const clothes = items.filter(item => item !== hidden).flatMap(item => coloredGarment(item) ?? [])
  if (clothes.length < 2) return
  const base = anchors.map(id => clothes.find(x => x.item.id === id)).find(Boolean)
    ?? clothes.find(x => x.item.category === 'outer') ?? clothes[0]
  const jeans = clothes.find(x => x.item.subcategory === '데님')
  const shoes = clothes.find(x => x.item.subcategory === '스니커즈')
  if (base.item.subcategory === '코트' && jeans && shoes &&
      shoes.lightness - jeans.lightness >= 0.15 && jeans.lightness - base.lightness >= 0.15) {
    return `${base.label}와 ${shoes.label} 사이에서 중간 톤의 ${jeans.label}이 두 색의 대비를 부드럽게 줄여줘요.`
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
      return { key: 'accent', priority: priority + 2, text: `${support.label} 옆에서는 ${accent.label}의 색이 더 또렷해 보여요.` }
    }
    if (other.item.category === 'shoes' && base.name === other.name && gap < 0.08) {
      return { key: 'shoes', priority, text: `${pair}에 같은 색이 반복돼 발끝까지 자연스럽게 이어져요.` }
    }
    if (relation === 'tone-on-tone' || (base.name === other.name && gap >= 0.08)) {
      return { key: 'tone', priority, text: `${dark.label}${dark.final ? '과' : '와'} ${light.label}${light.final ? '은' : '는'} 비슷한 색이라도 밝기가 달라 밋밋하지 않아요.` }
    }
    if (gap >= 0.2) {
      const inner = light.item.category === 'top' && dark.item.category === 'outer'
      const object = light.label + (light.final ? '을' : '를')
      if (inner && used.has('inner')) {
        return { key: 'layers', priority, text: `${pair}${other.final ? '은' : '는'} 밝기가 달라서 겹쳐 입어도 잘 구분돼요.` }
      }
      return {
        key: inner ? 'inner' : 'contrast', priority: priority + 1,
        text: inner
          ? `${dark.label} 안에 밝은 ${object} 입으면 목선 주변이 환해 보여요.`
          : `${dark.label}${dark.final ? '과' : '와'} 대비돼서 ${light.label}${light.final ? '이' : '가'} 더 밝아 보여요.`,
      }
    }
    if (base.name === other.name) {
      return { key: 'same', priority, text: `${pair}${other.final ? '은' : '는'} 색이 비슷해 경계가 부드럽게 이어져요.` }
    }
    if (gap < 0.14) {
      return { key: 'soft', priority, text: `${pair}${other.final ? '은' : '는'} 밝기가 비슷해서 어느 한쪽도 튀지 않아요.` }
    }
    return { key: 'step', priority, text: `${dark.label}보다 ${light.label}${light.final ? '이' : '가'} 살짝 밝아서 두 색이 부드럽게 이어져요.` }
  })
  // 비슷한 색 관계가 반복될 때는 다른 옷의 배색도 비교하되 중심 옷을 유지한다.
  const rank = (x: typeof options[number]) => x.priority - (used.has(x.key) ? 4 : 0)
  const choice = options.sort((a, b) => rank(b) - rank(a))[0]
  used.add(choice.key)
  return choice.text
}

/** 소매나 밑단을 다루는 조언과 옷을 고른 근거를 구분한다. */
export function isWearingAdvice(tip: string) {
  return /보세요|주세요|하세요|봐요|두세요|입으세요|앞자락|(?:소매|밑단|바짓단|목선).{0,14}(?:접|걷|넣|맞추|정리|꺼내|보이|드러)|(?:앞|겉옷|코트|재킷)을?\s*(?:열|잠|여미)/.test(tip)
}

/** 옷 이름을 나열한 뒤 칭찬만 붙인 문장은 설명 근거로 쓰지 않는다. */
export function isVaguePair(text: string) {
  return /(?:잘\s*어울려요|잘\s*맞아요|좋은\s*조합이에요|조화로워요|멋스러워요|예뻐요)[.!]?$/.test(text.trim()) &&
    !/덕에|덕분에|해서|라서|니까|어도|아도|반면|지만|면서|대비/.test(text)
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
  const weak = !tip || advice || isVaguePair(tip) || /단정한 인상을 줘요|매치했어요|조합이에요|어우러져요|조합해.{0,20}골랐어요/.test(tip)
  // 편안함을 요청했는데 격식만 설명한 경우에는 관찰된 핏 등 구체적인 선택 근거를 우선한다.
  const missingComfort = request?.comfortPreferred && !/편안|편하|편한|활동|가볍|가벼|넉넉|여유\s*있/.test(tip)
  const evidence = request && (weak || missingComfort) ? chatPairReason(items, request) : undefined
  const why = evidence ?? (weak ? chatStyle(items)?.reason : tip)
  const palette = chatColorReason(items, anchors, used)
  const lead = why || fallback
  if (!lead && palette) {
    const occasion = request?.occasion
    const when = occasion === 'date' ? '데이트할 땐 ' : occasion === 'work' || /출근/.test(message) ? '출근할 땐 '
      : occasion === 'weekend' ? '주말엔 ' : ''
    return { summary: when + palette, palette }
  }
  if (lead && palette) return { summary: lead + (/[.?]$/.test(lead) ? ' ' : '. ') + palette, palette }
  return { summary: lead, palette }
}
