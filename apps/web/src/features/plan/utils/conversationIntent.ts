import type { ClothingCategory, Season, TodayOutfitColorScheme, WardrobeItem } from '@closet/types'
import { closetCategoryLabels, closetSubcategoryOptions } from '../../closet/constants'
import { areColorNamesCompatible } from '../../closet/utils/similarWardrobeItems'
import { wardrobeItemHasCategory } from '../../closet/utils/wardrobeCategories'
import { matchRequest } from '../components/today-outfit-recommendation/matchRequest'

export interface ConversationGarment {
  label: string
  category: ClothingCategory | null
  itemIds: string[]
  /** 정확한 후보와 분리해 사용자가 대체를 선택했을 때만 쓴다. */
  alternativeIds: string[]
}

export interface ConversationIntent {
  action: 'recommend' | 'replace' | 'keep' | 'restore' | 'weather' | 'unknown'
  garments: ConversationGarment[]
  excludedItemIds: string[]
  colorScheme?: TodayOutfitColorScheme
  preferredColor?: string
  /** null이면 이전 요청의 분위기를 해제한다. */
  mood?: 'masculine' | 'street' | null
  /** false는 앞서 요청한 편안함을 명시적으로 해제한다. */
  comfortPreferred?: boolean
  occasion?: 'casual' | 'work' | 'weekend' | 'date'
  brightness?: 'lighter' | 'darker'
  season?: Season
  day?: 'today' | 'tomorrow'
  /** 0부터 시작하는 코디 번호. 복원 요청에 번호가 없으면 직전 결과를 쓴다. */
  restoreIndex?: number
}

function compact(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s.,!~?·]+/gu, '').replaceAll('자켓', '재킷').replaceAll('카디건', '가디건')
}

const categories = new Map<string, ClothingCategory>()
for (const category of Object.keys(closetSubcategoryOptions) as ClothingCategory[]) {
  if (category === 'other') continue
  for (const label of [closetCategoryLabels[category], ...closetSubcategoryOptions[category]]) {
    categories.set(compact(label), category)
  }
}
const aliases: Record<string, [ClothingCategory, string]> = {
  바지: ['bottom', '바지'], 팬츠: ['bottom', '바지'], 치마: ['bottom', '스커트'],
  데님팬츠: ['bottom', '데님'], 데님바지: ['bottom', '데님'], 청바지: ['bottom', '데님'],
  겉옷: ['outer', '아우터'], 외투: ['outer', '아우터'], 점퍼: ['outer', '점퍼'],
  이너: ['top', '상의'], 반팔티셔츠: ['top', '반팔'], 긴팔티셔츠: ['top', '긴팔'],
  운동화: ['shoes', '스니커즈'], 티셔츠: ['top', '티셔츠'], 스웨터: ['top', '니트'],
  후드티: ['top', '후드'], 풀오버: ['top', '풀오버'], 목폴라: ['top', '목폴라'],
}
for (const [word, [category]] of Object.entries(aliases)) categories.set(word, category)
const garmentWords = [...categories.keys()].sort((a, b) => b.length - a.length)
const colorPrefix = /^(?:검은|검정|까만|블랙|하얀|화이트|흰|그레이|회색|네이비|남색|레드|빨간|블루|파란|그린|초록|브라운|갈색|핑크|분홍|옐로우|노란|퍼플|보라|베이지|아이보리|카키|올리브|차콜|크림|주황|오렌지|black|white|grey|gray|blue|red|green|navy|brown)색?/
const ids = (items: WardrobeItem[]) => items.map(item => item.id)

/** '낼'은 문장이나 단어가 시작할 때만 날짜로 보고 '지낼' 같은 동사는 제외한다. */
export function conversationDay(text: string): ConversationIntent['day'] {
  if (text.includes('내일') || /(?:^|\s)낼(?=\s|$|은|도|아침|저녁|출근|데이트|입|날씨)/.test(text)) return 'tomorrow'
  if (text.includes('오늘')) return 'today'
}

/** '이너는 흰색'의 색은 이너에 묶되 '코트는 흰 니트와'의 색은 다음 옷에 남긴다. */
function colorAfterGarment(text: string) {
  if (!/^[은는]/.test(text)) return ''
  const color = text.slice(1).match(colorPrefix)?.[0]
  if (!color || garmentWords.some(word => text.startsWith(word, color.length + 1))) return ''
  return color
}

/** 대체 제안은 같은 종류 중 요청한 색과 가까운 계열을 먼저 보여준다. */
function suggestAlternatives(pool: WardrobeItem[], matches: WardrobeItem[], color: string) {
  const exact = new Set(matches)
  const alternatives = pool.filter(item => !exact.has(item))
  if (!color) return ids(alternatives)
  const family = color.replace(/검은|까만/, '검정').replace(/하얀|흰/, '화이트')
  const nearby = alternatives.filter(item => areColorNamesCompatible(family, item.colorName))
  return ids(nearby.length ? nearby : alternatives)
}

/** 추천과 한 벌 교체 모두 상품명부터 구분한다. 남은 표현에서 읽은 코디 번호는 복원이나 교체 대상 지정에 쓴다. */
export function readConversationGarments(message: string, items: WardrobeItem[]) {
  const text = compact(message).replace(/블랙[앤&]화이트/g, '무채색')
  const active = items.filter(item => !item.archivedAt && item.category && item.category !== 'other' && item.classificationStatus === 'classified')
  const named = active.map(item => ({ item, key: compact(item.name) }))
    .filter(({ key }) => key.length >= 2 && !categories.has(key) && text.includes(key))
    .sort((a, b) => b.key.length - a.key.length)
  const garments: ConversationGarment[] = []
  const mentionedCategories = new Set<ClothingCategory>()
  const excluded = new Set<string>()
  let rest = ''
  for (let i = 0; i < text.length;) {
    const tail = text.slice(i)
    const prefix = tail.match(colorPrefix)?.[0] ?? ''
    const word = garmentWords.find(key => tail.startsWith(key, prefix.length) &&
      !(key === '이너' && /(?:디자|라)$/.test(text.slice(0, i))))
    // '검정 코트' 같은 일반 명칭이 옷 이름과 같아도 그 한 벌로 고정하지 않는다.
    const product = named.find(({ key }) => tail.startsWith(key) && (word
      ? key.length > prefix.length + word.length : key.length >= prefix.length))
    const suffix = !product && !prefix && word ? colorAfterGarment(tail.slice(word.length)) : ''
    const color = prefix || suffix
    if (!product && !word && !color) {
      rest += text[i++]
      continue
    }
    const label = product ? product.item.name : [color, word].filter(Boolean).join(' ')
    const category = product ? product.item.category : word ? categories.get(word)! : null
    if (category) mentionedCategories.add(category)
    const pool = category ? active.filter(item => wardrobeItemHasCategory(item, category)) : active
    const type = word && (aliases[word]?.[1] ?? word)
    const byType = type ? matchRequest(type, pool) : pool
    const byKind = type === '데님' && type !== word ? matchRequest('바지', byType) : byType
    const matches = product
      ? named.filter(({ key }) => key === product.key).map(({ item }) => item)
      : color ? matchRequest(color, byKind) : byKind
    i += product?.key.length ?? (color.length + (word?.length ?? 0) + (suffix ? 1 : 0))
    if (/^(?:은|는|을|를|이|가)?(?:말고|대신|빼고|제외|빼줘|없이)/.test(text.slice(i))) {
      for (const item of matches) excluded.add(item.id)
      continue
    }
    // ‘하의는 청바지로’처럼 같은 자리를 다시 지정하면 구체적인 조건만 남긴다.
    const previous = garments.at(-1)
    if (previous && previous.category === category && category &&
      (aliases[previous.label]?.[1] ?? previous.label) === closetCategoryLabels[category]) {
      garments.pop()
    }
    const alternatives = color && byKind.length ? byKind : pool
    garments.push({ label, category, itemIds: ids(matches), alternativeIds: suggestAlternatives(alternatives, matches, color) })
  }
  for (const garment of garments) {
    garment.itemIds = garment.itemIds.filter(id => !excluded.has(id))
    garment.alternativeIds = garment.alternativeIds.filter(id => !excluded.has(id))
  }
  const number = rest.match(/(?:첫|두|세)(?:번째|째)|[1-9]번(?:째)?|코디[1-9](?![0-9]|가지|개)/)?.[0]
  let index: number | undefined
  if (number) {
    const ordinal = ['첫', '두', '세'].indexOf(number[0])
    index = ordinal >= 0 ? ordinal : Number(number.match(/\d/)?.[0]) - 1
  }
  let brightness: ConversationIntent['brightness']
  if (/밝게|밝은|어두운데|너무어두|화사/.test(rest)) brightness = 'lighter'
  else if (/어둡게|어두운|너무밝|짙게/.test(rest)) brightness = 'darker'
  return { rest, garments, excludedItemIds: [...excluded], mentionedCategories, number, index, brightness }
}

/** 승인 전에는 기기에서 명시 조건과 무료로 처리할 동작을 찾는다. 날짜·추천 보류와 실제 조합 가능 여부는 추천 단계에서 확인한다. */
export function parseConversationIntent(text: string, items: WardrobeItem[]): ConversationIntent {
  const { rest, garments, excludedItemIds, index, brightness } = readConversationGarments(text, items)
  const intent: ConversationIntent = { action: 'unknown', garments, excludedItemIds }
  const day = conversationDay(text)
  if (day) intent.day = day

  if (index !== undefined || /복원|되돌|돌려줘|돌아가|(?:아까|이전)(?:걸|거|코디)?(?:으로|로|보여|다시|가나아|이좋|$)|원래대로|처음걸/.test(rest)) {
    intent.action = 'restore'
    if (index !== undefined) intent.restoreIndex = index
    return intent
  }
  if (/추울|더울|쌀쌀할|춥지|덥지|따뜻할|날씨어때|기온어때|입어도될까/.test(rest)) {
    intent.action = 'weather'
    return intent
  }

  // ‘검정색으로’는 ‘검정 코트’와 달리 옷의 종류나 특정 상품을 고정하지 않는다.
  const colors = garments.filter(garment => garment.category === null)
  if (colors.length === 1) {
    intent.preferredColor = colors[0].label
    garments.splice(garments.indexOf(colors[0]), 1)
  }
  // 확인 단계에서 이어 쓴 정정까지 읽고 마지막 분위기를 적용한다.
  const moods = rest.matchAll(/(?:(스트릿|스트리트|스트리드|streetwear|street)|남성적|남자답|남자다운|매니시|매니쉬|매스큘린|머스큘린|masculine|mannish)(?:인|한|게|하게)?(?:느낌|스타일|분위기|룩)?(?:은|는|을|를|이)?(말고|빼고|제외|빼줘|없이|싫|아니|아닌)?/gi)
  for (const mood of moods) intent.mood = mood[2] ? null : mood[1] ? 'street' : 'masculine'
  if (/무채색|모노톤|흑백/.test(rest)) intent.colorScheme = 'achromatic'
  else if (rest.includes('톤온톤')) intent.colorScheme = 'tone-on-tone'
  else if (rest.includes('톤인톤')) intent.colorScheme = 'tone-in-tone'
  else if (rest.includes('포인트')) intent.colorScheme = 'accent'
  // 활동성을 복장 규정과 별개로 읽는다. 확인 중 조건을 고칠 때는 마지막 표현이 우선한다.
  const comfort = rest.matchAll(/편(?:안)?(?:한|하게|함|했으면|해도)|활동성(?:좋|있|위주|을?고려)?|움직이기좋|(?:많이|오래)(?:걸어|걸을|걷)/g)
  for (const match of comfort) {
    if (rest[match.index - 1] === '불') continue
    const after = rest.slice(match.index + match[0].length)
    intent.comfortPreferred = !/^(?:느낌|스타일|분위기|(?:출근|데이트|주말)?(?:룩|코디)|거|것|게|옷)?(?:은|는|을|를|이)?(?:말고|빼고|제외|빼줘|보다|필요없|아니라|아닌)/.test(after)
  }
  const event = rest.match(/출근|오피스|면접|회사|직장|데이트|소개팅|첫만남/g)?.at(-1)
  if (event) intent.occasion = /데이트|소개팅|첫만남/.test(event) ? 'date' : 'work'
  else if (/캐주얼|캐쥬얼/.test(rest)) intent.occasion = 'casual'
  else if (/단정|포멀/.test(rest)) intent.occasion = 'work'
  else if (/주말|나들이/.test(rest)) intent.occasion = 'weekend'
  else if (intent.comfortPreferred && /룩|코디/.test(rest)) intent.occasion = 'casual'
  if (brightness) intent.brightness = brightness
  if (rest.includes('봄')) intent.season = 'spring'
  else if (rest.includes('여름')) intent.season = 'summer'
  else if (rest.includes('가을')) intent.season = 'autumn'
  else if (rest.includes('겨울')) intent.season = 'winter'

  if (garments.length && /바꿔|바꾸|교체|말고|대신|다른/.test(rest)) intent.action = 'replace'
  else if (garments.length && /유지|고정|그대로/.test(rest)) intent.action = 'keep'
  else if (garments.length || excludedItemIds.length || intent.preferredColor || intent.mood !== undefined || intent.comfortPreferred !== undefined || intent.colorScheme || intent.occasion || intent.brightness || intent.season ||
    /코디추천|추천해|코디해|골라줘|뭐입|날씨에맞|날씨로추천|다시추천|다른코디/.test(rest)) intent.action = 'recommend'
  return intent
}
