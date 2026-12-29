import type { OutfitReplacement } from '@closet/types'
import { fashionTypeLabels } from '../classification/taxonomy.js'
import { getComfortFeature, type OutfitRequestPreferences, type StyleRuleItem } from './outfit-style-rules.js'

const roleNames = {
  top: '이너', bottom: '하의', dress: '원피스', midlayer: '중간 옷', outer: '겉옷', shoes: '신발', accessory: '소품',
}

interface ChangeOption {
  target: StyleRuleItem
  role: keyof typeof roleNames
  item: StyleRuleItem
  brightness: OutfitReplacement['brightness']
  warmer: boolean
}

// 직접 적은 이름이나 임의의 세부종류를 동작 문구에 넣지 않는다.
function garmentType(item: StyleRuleItem) {
  return fashionTypeLabels.find(entry => entry.category === item.category &&
    (entry.label === item.subcategory || entry.subcategory === item.subcategory))?.label
}

function finalConsonant(word: string) {
  return (word.charCodeAt(word.length - 1) - 0xac00) % 28
}

function direction(word: string) {
  const final = finalConsonant(word)
  return word + (final === 0 || final === 8 ? '로' : '으로')
}

function describeChange(option: ChangeOption, request?: OutfitRequestPreferences, temperature?: number) {
  const { role, target, item, brightness, warmer } = option
  const name = roleNames[role]
  const object = name + (finalConsonant(name) ? '을' : '를')
  const kind = garmentType(item)
  const changedKind = kind && kind !== name && kind !== garmentType(target)
  // 짧은 동작 세 개가 작은 화면에서도 같은 줄에 놓이도록 옷 종류로 알 수 있는 부위는 생략한다.
  const change = changedKind ? direction(kind) : '다른 ' + direction(name)
  const shade = object + (brightness === 'lighter' ? ' 밝게' : ' 어둡게')
  if (brightness && brightness === request?.brightness) return { priority: 0, label: shade }
  if (request?.comfortPreferred && getComfortFeature(item)) return { priority: 0, label: change }
  if (warmer && temperature !== undefined && temperature < 12 && (role === 'outer' || role === 'midlayer')) {
    return { priority: 0, label: '따뜻한 ' + (role === 'midlayer' && kind && kind.length <= 3 ? kind : name) }
  }
  if (request?.candidateItemIds?.includes(item.id) || request?.preferredColorItemIds?.includes(item.id)) {
    return { priority: 0, label: change }
  }
  if (brightness && !request?.brightness && (!changedKind || role === 'top')) return { priority: 1, label: shade }
  return { priority: changedKind ? 2 : 3, label: change }
}

/**
 * 유효한 한 벌 교체 중 요청과 관련된 변경, 밝기 조정, 다른 종류 순으로 제안한다.
 * 같은 우선순위에서는 기존 적합도 순서를 지키고 겸용 옷이 두 부위에 중복 노출되지 않게 한다.
 */
export function chooseOutfitChanges<T extends ChangeOption>(options: T[], request?: OutfitRequestPreferences, temperature?: number) {
  const ranked = options.map(option => ({ option, ...describeChange(option, request, temperature) }))
    .sort((a, b) => a.priority - b.priority)
  const selected: typeof ranked = []
  for (const candidate of ranked) {
    const { target, item } = candidate.option
    if (selected.some(({ option, label }) =>
      option.target.id === target.id || option.item.id === item.id || label === candidate.label)) continue
    selected.push(candidate)
    if (selected.length === 3) break
  }
  return selected
}
