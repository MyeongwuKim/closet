import type { WardrobeItem } from '@closet/types'
import { closetCategoryLabels } from '../../../closet/constants'

const colors = [
  ['블랙', '검은', '검정', '까만', 'black'],
  ['화이트', '하얀', '흰', '하양', 'white'],
  ['그레이', '회색', 'gray', 'grey'],
  ['네이비', '남색', '곤색', 'navy'],
  ['레드', '빨간', '빨강', '붉은', 'red'],
  ['블루', '파란', '파랑', 'blue'],
  ['그린', '초록', '녹색', 'green'],
  ['브라운', '갈색', 'brown'],
  ['핑크', '분홍'], ['옐로우', '노란', '노랑'], ['퍼플', '보라'],
  ['베이지'], ['아이보리'], ['카키'], ['올리브'], ['차콜'], ['크림'], ['오렌지', '주황'],
]
const aliases = new Map(colors.flatMap(([color, ...words]) =>
  [color, ...words].flatMap(word => [word, word.endsWith('색') ? word : word + '색'].map(key => [key, color] as const))))
const prefixes = [...aliases.keys()].sort((a, b) => b.length - a.length)

function normalize(text: string) {
  return text.toLowerCase().replace(/[\s?.!,~]+/g, '')
    .replace(/자켓/g, '재킷').replace(/카디건/g, '가디건').replace(/청바지/g, '데님')
}

/** 요청의 색과 종류를 모두 만족하는 기준 옷을 찾는다. 해석하지 못한 단어는 무시하지 않고 상품명과 대조한다. */
export function matchRequest(text: string, items: WardrobeItem[]): WardrobeItem[] {
  const query = normalize(text)
    .replace(/^(오늘은?|내옷장에서|내옷장에있는|이번엔|혹시|코디추천|추천해줘)+/, '')
    .replace(/(을|를|이랑|랑|에|으로|로|중심|위주|기준|입고|입을|활용해서|어울리는|맞춰서|코디|좀|추천|해주셈|해줘요|해주세요|해줘|해줄래|부탁해|짜줘|보여줘|골라줘)+$/, '')
  if (!query) return []
  const prefix = prefixes.find(word => query.startsWith(word))
  const color = prefix && aliases.get(prefix)
  const garment = query.slice(prefix?.length ?? 0)
  const category = garment.replace(/^(겉옷|외투|아우터웨어)$/, '아우터')
  const isCategory = Object.values(closetCategoryLabels).some(label => normalize(label) === category)

  return items.filter(item => {
    if (item.archivedAt || !item.category || item.category === 'other' || item.classificationStatus !== 'classified') return false
    if (color && ![item.colorName, item.colorDetailName].some(name => name && aliases.get(normalize(name)) === color)) return false
    if (!garment) return true
    if (isCategory) return [item.category, ...item.additionalCategories].some(key => normalize(closetCategoryLabels[key]) === category)
    const name = normalize(item.name)
    const subtype = normalize(item.subcategory ?? '')
    if (garment === '바지' || garment === '팬츠') return item.category === 'bottom' && subtype !== '스커트' && !/치마|스커트/.test(name)
    return subtype === garment || name.includes(garment)
  })
}
