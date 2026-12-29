import { getItemLightness } from './outfit-color-rules.js'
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

/** 한 문장에 조언이 여럿이면 먼저 언급한 부분을 기준으로 삼고, 다른 코디와 겹치면 새 조언을 찾는다. */
export function stylingFocus(tip: string, used?: ReadonlySet<string>) {
  const matches = focusPatterns.map(([key, pattern]) => ({ key, index: tip.search(pattern) }))
    .filter(match => match.index >= 0).sort((a, b) => a.index - b.index)
  return (matches.find(({ key }) => !used?.has(key)) ?? matches[0])?.key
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
    if (roomier(pants) && shoes === '로퍼' && /팬츠|데님|슬랙스|바지/.test(bottom ?? '')) {
      return bottom === '슬랙스'
        ? '슬랙스는 통이 여유로운 걸로 고르고, 로퍼로 출근에 필요한 격식을 갖췄어요.'
        : '통이 넓은 바지 아래로 로퍼 앞코를 살짝 드러내면 밑단이 덜 무거워 보여요.'
    }
    if (shoes === '스니커즈' && outer === '재킷') return '출근길에 스니커즈를 신어도 재킷을 걸치면 덜 캐주얼해 보여요.'
    if (roomier(top) && (shoes === '구두' || shoes === '로퍼')) {
      return '상의는 품이 넉넉한 걸로 고르고, 겉옷을 벗어도 차려입은 느낌이 남도록 신발에 힘을 줬어요.'
    }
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
  const outerLight = getItemLightness(layer)
  const bottomLight = getItemLightness(pants)
  if (outerLight === undefined || bottomLight === undefined) return chatStyle(items)?.reason
  if (outer === '코트' && bottom === '데님' && footwear?.subcategory === '스니커즈') {
    const shoeLight = getItemLightness(footwear)
    if (shoeLight !== undefined && shoeLight - bottomLight >= 0.15 && bottomLight - outerLight >= 0.15) {
      return '짙은 코트와 밝은 스니커즈 사이에 중간 톤의 데님을 입으면 신발만 튀지 않아요.'
    }
  }
  const topLight = getItemLightness(top)
  if (topLight !== undefined && topLight - Math.max(outerLight, bottomLight) >= 0.2) {
    return top.subcategory === '니트'
      ? '겉옷과 하의보다 밝은 니트에 시선이 가요.'
      : '겉옷과 하의보다 밝은 상의가 얼굴 쪽으로 시선을 끌어 줘요.'
  }
  return chatStyle(items)?.reason
}

/** 모델이 인상만 나열하거나 같은 조언을 반복하면 선택한 옷에서 확인한 다른 근거를 찾는다. */
export function concreteChatReason(items: StyleRuleItem[], tip: string, used: Set<string>) {
  const focus = stylingFocus(tip, used)
  if (focus && !used.has(focus)) {
    used.add(focus)
    return
  }
  if (!focus && !/인상|분위기|단정|차분|정돈|마무리|균형|격식|조합|어울|편안|느낌/.test(tip)) return

  const top = items[0]
  const outer = items.find(item => item.category === 'outer')
  const pants = items.find(item => item.category === 'bottom')
  const shoes = items.find(item => item.category === 'shoes')
  const options = new Map<string, string>()
  if (top.category === 'top' && pants && outer && items[1] === pants && items[2] === outer && /^(코트|재킷|자켓|점퍼|패딩)$/.test(outer.subcategory ?? '')) {
    const jacket = outer.subcategory!.replace('자켓', '재킷')
    if (top.subcategory === '후드') {
      options.set('hood', `후드를 ${jacket} 밖으로 꺼내 펼치면 목 뒤에 천이 겹쳐서 불룩해지는 걸 줄일 수 있어요.`)
    }
    const inner = /^(니트|셔츠|맨투맨|가디건|풀오버|티셔츠)$/.test(top.subcategory ?? '') ? top.subcategory : '상의'
    const subject = inner === '맨투맨' ? '이' : '가'
    const object = inner === '맨투맨' ? '을' : '를'
    const a = getItemLightness(top)
    const b = getItemLightness(outer)
    const canOpen = ['buttons', 'zipper', 'wrap'].includes(frontOpeningStyle(outer) ?? '') && getObservedRecommendationAttributes(outer)
    if (canOpen && a !== undefined && b !== undefined && Math.abs(a - b) >= 0.2) {
      options.set('opening', a > b
        ? `${jacket} 앞을 조금 열어 보세요. 안쪽에 밝은 ${inner}${subject} 보여서 시선이 자연스럽게 위로 가요.`
        : `밝은 ${jacket} 안에 짙은 ${inner}${object} 받쳐 입으면 앞을 열었을 때 세로선이 또렷해져요.`)
    }
  }
  if (pants && /^(슬랙스|데님|치노 팬츠|팬츠|와이드 팬츠)$/.test(pants.subcategory ?? '')) {
    const bottom = pants.subcategory
    if (shoes && /^(스니커즈|로퍼|부츠|구두|모카신)$/.test(shoes.subcategory ?? '')) {
      const a = getItemLightness(pants)
      const b = getItemLightness(shoes)
      if (a !== undefined && b !== undefined && Math.abs(a - b) >= 0.2) {
        options.set('hem', `${bottom}보다 ${b > a ? '밝은' : '짙은'} ${shoes.subcategory}에 시선이 가요. 밑단은 신발 위에서 접히지 않게 정리해 보세요.`)
      } else if (pants.subcategory === '와이드 팬츠' && shoes.subcategory !== '부츠') {
        options.set('hem', `와이드 팬츠로 ${shoes.subcategory} 앞코까지 가리지 않게 밑단을 정리하면 바지 폭이 더 또렷해 보여요.`)
      }
    }
    if (top.category === 'top' && ['relaxed', 'oversized'].includes(getObservedRecommendationAttributes(pants)?.silhouette ?? '')) {
      options.set('waist', `여유 있는 ${bottom}에 상의 앞자락만 살짝 넣으면 허리선이 또렷해져요.`)
    }
  }
  for (const [key, reason] of options) {
    if (used.has(key)) continue
    used.add(key)
    return reason
  }
}
