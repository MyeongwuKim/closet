/** 코디 선택·AI 생성에 전달할 수 있는 아이템의 최대 개수. */
export const MAX_OUTFIT_ITEMS = 8

/**
 * 코디를 구성할 최소 옷 개수다. 원피스는 상의와 하의를 모두 대신하므로 한 벌도 충분하다.
 * @param {readonly Pick<import('./outfitItems.js').WardrobeItemKindInput, 'category'>[]} items
 */
export function hasMinimumOutfitItems(items) {
  return items.length >= 2 || items[0]?.category === 'dress'
}

const bagPattern = /가방|백팩|배낭|토트백|숄더백|크로스백|에코백|캔버스\s*백|메신저백|보스턴백|클러치|(?:\b(?:bag|handbag|backpack|rucksack|tote|crossbody)\b)/iu
const genericSubcategories = new Set(['', '기타', '액세서리', '악세서리', 'accessory', 'other'])

/**
 * 액세서리·기타 중 가방을 구분한다. 구체적인 세부 분류를 우선하고,
 * 분류가 비어 있거나 포괄적인 구버전 아이템만 이름의 가방 표현으로 보완한다.
 * 벨트·장갑처럼 다른 세부 분류가 있는 아이템은 이름에 가방 표현이 있어도 제외한다.
 * @param {import('./outfitItems.js').WardrobeItemKindInput} item
 * @returns {boolean}
 */
export function isBagItem(item) {
  if (item.category !== 'accessory' && item.category !== 'other') return false
  const subcategory = (item.subcategory ?? '').normalize('NFKC').trim().toLocaleLowerCase()
  if (bagPattern.test(subcategory)) return true
  return genericSubcategories.has(subcategory) && bagPattern.test(item.name.normalize('NFKC'))
}

/**
 * 추천과 룩북에서 같은 착용 위치를 사용한다. 구체적인 분류가 있으면 상품명의 다른 소품명은 무시한다.
 * @param {import('./outfitItems.js').WardrobeItemKindInput} item
 * @returns {import('./outfitItems.js').AccessoryRole | undefined}
 */
export function getAccessoryRole(item) {
  if (item.category !== 'accessory' && item.category !== 'other') return
  if (isBagItem(item)) return 'bag'
  const subcategory = (item.subcategory ?? '').normalize('NFKC').trim().toLocaleLowerCase()
  const text = genericSubcategories.has(subcategory) ? item.name.normalize('NFKC') : subcategory
  if (/안경|선글라스|썬글라스|고글|\b(?:glasses|eyeglasses|sunglasses|eyewear|goggles)\b/iu.test(text)) return 'eyewear'
  if (/모자|비니|볼\s*캡|야구캡|캡모자|^캡$|베이스볼\s*캡|버킷\s*햇|베레모|스냅백|페도라|헤어밴드|귀마개|\b(?:hat|cap|beanie|beret|fedora|headband|earmuffs)\b/iu.test(text)) return 'head'
  if (/목도리|머플러|스카프|넥워머|\b(?:scarf|muffler|neckwarmer)\b/iu.test(text)) return 'neck'
  return item.category === 'accessory' ? 'other' : undefined
}

/**
 * 목 아래만 보여 주는 룩북에서 옷장 사진으로 따로 표시할 소품을 판별한다.
 * @param {import('./outfitItems.js').WardrobeItemKindInput} item
 */
export function isLookbookPhotoAccessory(item) {
  const role = getAccessoryRole(item)
  return role === 'head' || role === 'eyewear'
}
