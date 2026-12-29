import type { ClothingCategory, WardrobeItem } from '@closet/types'
import { isWardrobeRecommendationPaused } from '@closet/types/wardrobe-preferences'
import { closetCategoryLabels } from '../../closet/constants'
import { wardrobeItemHasCategory } from '../../closet/utils/wardrobeCategories'
import { conversationDay, parseConversationIntent, readConversationGarments } from './conversationIntent'
import type { OutfitSelection } from './conversationOutfit'

type Replacement =
  | { kind: 'swap'; index: number; targetItemId: string; brightness?: 'lighter' | 'darker'; warmer?: boolean; allowedItemIds?: string[] }
  | { kind: 'notice'; note: string }

/** 상의로 등록한 옷도 중간 옷이나 겉옷으로 쓰일 수 있어 이너와 구분한다. */
function matchesRole(item: WardrobeItem, category: ClothingCategory) {
  const layer = item.fashionAttributes?.layerRole
  if (category === 'top' && (layer === 'outer' || layer === 'mid')) return false
  if (category === 'outer' && layer === 'outer') return true
  if (category === 'midlayer' && layer === 'mid') return true
  return wardrobeItemHasCategory(item, category)
}

/**
 * 결과에서 입력한 한 벌 교체를 사진 선택과 같은 무료 경로로 보낸다.
 * 다른 조건이나 질문은 기존 대화 판정에 맡기고, 교체로 확인한 뒤 대상이나 후보가 없으면 안내로 끝낸다.
 */
export function parseConversationReplacement(
  message: string, selection: OutfitSelection, wardrobe: WardrobeItem[],
): Replacement | undefined {
  if (conversationDay(message)) return
  const { request, choices } = selection
  const available = wardrobe.filter(item => !item.archivedAt && item.category && item.category !== 'other' &&
    item.classificationStatus === 'classified' && !isWardrobeRecommendationPaused(item, request.date))
  const { rest, garments, excludedItemIds, mentionedCategories, number, index, brightness } =
    readConversationGarments(message, available)
  const instruction = (number ? rest.replace(number, '') : rest)
    .replace(/^(?:아까|지금|현재|선택한|이번|이)?(?:코디|조합)?(?:에서|의|중)?/, '')
  // ‘바지는 그대로 두고 코트만’이면 바지는 이번 교체에서만 유지한다.
  const keep = garments.length === 2 && /^[은는을를]?그대로두고/.test(instruction) ? garments[0] : undefined
  const category = keep ? garments[1].category : [...mentionedCategories][0]
  if (!category || mentionedCategories.size !== (keep ? 2 : 1)) return
  const change = keep ? instruction.replace(/^[은는을를]?그대로두고/, '') : instruction
  const warmer = /따[뜻듯](?:한|하게)/.test(change)
  if (!brightness && !warmer && !/만|다른|바꿔|바꾸|바꿀래|교체|변경|말고|대신|아니|빼고|제외|로/.test(change)) return
  // 조사와 교체 표현을 걷어내도 스타일·날씨·고정 같은 조건이 남으면 기존 대화 판정에 맡긴다.
  const other = change
    .replace(/따[뜻듯](?:한|하게)|밝게|어둡게|짙게|화사하게|(?:밝은|어두운|화사한)(?:색[상감]?|톤)?/g, '')
    .replace(/바꿔|바꾸고싶어|바꿀래|교체|변경|다른|말고|대신|아니라|아니|빼고|제외|추천|골라|보여|부탁|혹시/g, '')
    .replace(/줄수있(?:어|을까)|주실래|주세요|줄래|주라|줘|해|요|조금|좀|더|으로|로|걸|거|옷|만|은|는|을|를|이|가/g, '')
  if (other) {
    // ‘신발을 메리제인으로 바꿔줘’처럼 원하는 종류를 읽지 못해도 다른 신발로 유료 추천하지 않는다.
    if (/^[을를은는만][가-힣a-z]+로(?:바꿔|교체|변경)/.test(change) &&
      !/룩|코디|스타일|느낌|분위기|날씨|기온|고정|유지/.test(change) && parseConversationIntent(change, []).action === 'unknown') {
      return { kind: 'notice', note: '원하는 종류를 찾지 못했어요. 코디에서 바꿀 옷의 사진을 눌러 직접 골라 주세요.' }
    }
    return
  }

  const selectedIndex = index ?? selection.index
  const choice = choices[selectedIndex]
  if (!choice) return { kind: 'notice', note: '이 번호의 코디는 아직 없어요.' }
  if (choice.items.some(item => !available.some(candidate => candidate.id === item.id))) {
    return { kind: 'notice', note: '옷장이 바뀌었어요. 새 코디를 요청해 주세요.' }
  }
  const current = new Set(choice.items.map(item => item.id))
  if (keep && !keep.itemIds.some(id => current.has(id))) return { kind: 'notice', note: '이 코디에는 유지하고 싶은 옷이 없어요.' }
  const targets = choice.items.filter(item => matchesRole(item, category))
  if (!targets.length) return { kind: 'notice', note: '이 코디에서 바꿀 옷을 찾지 못했어요.' }
  if (targets.length > 1) return { kind: 'notice', note: '바꿀 옷을 사진에서 골라 주세요.' }
  const targetItemId = targets[0].id
  if (request.pinned.some(id => id === targetItemId || !current.has(id))) {
    return { kind: 'notice', note: '고정한 옷을 유지할 수 없어요. 고정을 풀고 다시 요청해 주세요.' }
  }
  if (request.directItemId === targetItemId) return { kind: 'notice', note: '직접 선택한 옷이에요. 다른 옷을 입으려면 새 요청을 시작해 주세요.' }

  // ‘바지를 슬랙스로’의 마지막 종류와 ‘이너만 흰색으로’의 별도 색 조건을 같은 후보에 적용한다.
  const garment = garments.findLast(group => group.category === category)
  const byRole = garment && [closetCategoryLabels[category], '이너', '겉옷', '외투', '바지', '팬츠'].includes(garment.label)
  const kind = garment && !byRole ? new Set(garment.itemIds) : undefined
  const color = garments.find(group => group.category === null)
  const colorMatches = color && new Set(color.itemIds)
  const blocked = new Set([...current, ...request.filters.excludedItemIds, ...excludedItemIds])
  const allowedItemIds = available.filter(item => !blocked.has(item.id) && matchesRole(item, category) &&
    (!kind || kind.has(item.id)) && (!colorMatches || colorMatches.has(item.id))).map(item => item.id)
  if (!allowedItemIds.length) return { kind: 'notice', note: '지금 조건에 맞는 다른 옷을 찾지 못했어요. 현재 코디를 유지할게요.' }
  const specific = kind || color || excludedItemIds.length > 0
  if (!specific && request.filters.requiredItemIds.includes(targetItemId)) {
    return { kind: 'notice', note: '처음 요청에서 고른 옷이에요. 대신 입을 옷의 종류나 색을 알려 주세요.' }
  }
  return {
    kind: 'swap', index: selectedIndex, targetItemId,
    ...(brightness && { brightness }), ...(warmer && { warmer }), ...(specific && { allowedItemIds }),
  }
}
