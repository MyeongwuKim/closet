import type { StyleRuleItem } from './outfit-style-rules.js'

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
