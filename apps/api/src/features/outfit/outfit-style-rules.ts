import type {
  ClothingCategory,
  Season,
} from '@prisma/client'
import type {
  FashionItemAttributes,
  FashionDesignType,
  FashionStyle,
  FashionMaterial,
  FashionPattern,
  FashionSilhouette,
  FashionTexture,
  TodayOutfitColorScheme,
  ThermalRecommendationContext,
} from '@closet/types'
import { pickStylingAttributes } from '../classification/fashionStyling.js'
import { chatItemBudget, chatRoleLimits, limitChatWardrobe, selectChatRoleItems } from './outfit-chat-pool.js'
import { garmentWarmth, warmthFit } from './outfit-warmth.js'
import { createRecentPalettePenalty, getColorHarmonyScore, getColorPaletteKey, getColorSchemeFitScore, getItemLightness } from './outfit-color-rules.js'

export { getColorHarmonyScore, getColorSchemeFitScore } from './outfit-color-rules.js'

export interface StyleRuleItem {
  id: string
  name: string
  category: ClothingCategory | null
  additionalCategories?: ClothingCategory[]
  subcategory: string | null
  colorName: string | null
  colorHex: string | null
  colorMode: string | null
  fashionAttributes?: unknown
  wearCount: number
  lastWornAt: Date | null
}

export interface OutfitCombination<T extends StyleRuleItem> {
  id: string
  items: T[]
  score: number
  warmthPenalty: number
}

/** 대화에서 지정한 옷과 색감은 필수 조건이며 상황·분위기·밝기는 순위에만 반영한다. */
export interface OutfitRequestPreferences {
  requiredItemIds: string[]
  preferredColorItemIds?: string[]
  candidateItemIds?: string[]
  mood?: 'masculine' | 'street'
  excludedItemIds: string[]
  strictColorScheme: boolean
  comfortPreferred?: boolean
  cleanPreferred?: boolean
  occasion?: 'work' | 'casual' | 'weekend' | 'date'
  brightness?: 'lighter' | 'darker'
}

// 착용자의 특성과 무관하게 옷에 드러나는 직선적인 핏과 테일러링·워크웨어 요소를 비교한다.
function getMannishStyleScore(item: StyleRuleItem) {
  if (item.category === 'shoes' || item.category === 'accessory') return 0
  const text = (item.name + (item.subcategory ?? '')).toLowerCase().replace(/\s+/g, '')
  const structured = /테일러|블레이저|슬랙스|옥스퍼드|워크셔츠|워크웨어|워크재킷|워크자켓|트러커|카고|스트레이트|일자핏|straight|blazer|workwear/.test(text)
  const { silhouette, material } = getFashionAttributes(item)
  const roomy = silhouette === 'relaxed' || silhouette === 'oversized'
  const sturdy = material === 'denim' || material === 'leather'
  return (structured ? 1 : 0) + (roomy ? 0.25 : 0) + (sturdy ? 0.25 : 0)
}

type Occasion = NonNullable<OutfitRequestPreferences['occasion']>

const occasionStyles: Record<Occasion, { styles: FashionStyle[]; designs: FashionDesignType[] }> = {
  work: { styles: ['minimal', 'classic', 'formal', 'smart_casual'], designs: ['blazer', 'oxford_shirt', 'slacks', 'derby_shoes', 'loafers'] },
  date: { styles: ['minimal', 'classic', 'dandy', 'smart_casual'], designs: ['cardigan', 'duffle_coat', 'chinos', 'jeans', 'loafers'] },
  weekend: { styles: ['casual', 'outdoor', 'sporty', 'workwear'], designs: ['jeans', 'cargo_pants', 'sneakers', 'sweatshirt'] },
  casual: { styles: ['casual', 'street', 'cityboy', 'sporty'], designs: ['jeans', 'hoodie', 'sweatshirt', 'sneakers'] },
}

/** 검증된 분석만 순위에 반영한다. 여러 단서가 겹쳐도 품목명 한 번의 가점보다 작게 제한한다. */
function observedStyleScore(item: StyleRuleItem, request: OutfitRequestPreferences, attributes: FashionItemAttributes) {
  const { occasion, comfortPreferred, cleanPreferred } = request
  if (attributes.confidence < 0.6 || (!occasion && !cleanPreferred)) return 0
  const { primaryStyle, secondaryStyles, designType, designComplexity, logoVisibility, visualWeight } =
    pickStylingAttributes(item.fashionAttributes)
  let score = 0
  if (occasion) {
    const { styles, designs } = occasionStyles[occasion]
    if (primaryStyle && styles.includes(primaryStyle)) score += 0.12
    else if (secondaryStyles?.some(style => styles.includes(style))) score += 0.06
    if (designType && designs.includes(designType)) score += 0.08
    if (occasion === 'work' && primaryStyle && ['sporty', 'outdoor', 'street'].includes(primaryStyle)) score -= 0.1
    if (comfortPreferred && attributes.silhouette === 'relaxed') score += 0.1
  }
  if (cleanPreferred || occasion === 'work' || occasion === 'date') {
    if (logoVisibility === 'large') score -= 0.12
    if (designComplexity === 'ornate') score -= 0.08
    if (attributes.silhouette === 'oversized') score -= 0.04
  }
  if (cleanPreferred) {
    if (primaryStyle === 'minimal') score += 0.1
    if (designComplexity === 'simple') score += 0.08
    if (logoVisibility === 'none') score += 0.06
    // 시각적 무게는 인상의 단서로만 쓰고 옷의 두께나 보온 점수로 환산하지 않는다.
    if (visualWeight === 'light') score += 0.04
  }
  return Math.max(-0.3, Math.min(0.3, score))
}

/** 출근에는 단정한 구성, 편안한 출근에는 격식을 조금 낮춘 구성을 우선한다. */
function getOccasionScore(item: StyleRuleItem, request: OutfitRequestPreferences) {
  const { occasion } = request
  const attributes = getFashionAttributes(item)
  const detail = observedStyleScore(item, request, attributes)
  if (!occasion) return detail
  const target = { work: request.comfortPreferred ? 0.6 : 0.75, date: 0.55, weekend: 0.35, casual: 0.2 }[occasion]
  const score = 1 - Math.abs(attributes.formality - target) + detail
  if (occasion !== 'work' && occasion !== 'date') return score
  const text = item.name + ' ' + (item.subcategory ?? '')
  if (/조거|트레이닝|운동복|슬리퍼|플리스|후드/.test(text)) return score - (occasion === 'work' ? 0.55 : 0.25)
  const preferred = occasion === 'work'
    ? /블레이저|블라우스|옥스퍼드|셔츠|슬랙스|로퍼|구두|테일러드/.test(text)
    : /니트|풀오버|가디건|원피스|치노|데님|로퍼|트러커|재킷|자켓/.test(text) || attributes.material === 'knit'
  return score + (preferred ? 0.35 : 0)
}

/** 상품명·종류 또는 확신도 높은 분석으로 확인되는 편한 차림의 단서만 순위와 설명에 함께 사용한다. */
export function getComfortFeature(item: StyleRuleItem) {
  const text = item.name + ' ' + (item.subcategory ?? '')
  const attributes = getFashionAttributes(item)
  const observed = attributes.confidence >= 0.6 ? attributes : undefined
  if (item.category === 'shoes') {
    if (text.includes('슬립온')) return '슬립온'
    if (text.includes('스니커즈')) return '스니커즈'
    if (text.includes('운동화')) return '운동화'
  }
  if (item.category === 'bottom' && !/스키니|슬림/.test(text)) {
    const shape = observed?.silhouette
    const roomy = shape && shape !== 'unknown'
      ? shape === 'relaxed' || shape === 'oversized'
      : /와이드|루즈|릴랙스|여유핏/.test(text)
    if (roomy) return 'roomy'
  }
  if (item.category === 'top' || item.category === 'midlayer') {
    if (text.includes('가디건')) return '가디건'
    const material = observed?.material
    const knit = material && material !== 'unknown' ? material === 'knit' : /니트|스웨터/.test(text)
    if (knit) return '니트'
  }
  if (isOuterLayer(item) && attributes.warmth !== 'heavy' &&
      (/경량|가벼운|얇은|점퍼|바람막이|블루종|트러커|재킷|자켓/.test(text) || observed?.warmth === 'light')) return 'outer'
}

/** 분석된 스트리트 스타일을 우선하고 분석이 없는 옷도 등록된 종류로 비교한다. */
function getStreetStyleScore(item: StyleRuleItem) {
  if (getFashionAttributes(item).confidence >= 0.6) {
    const { primaryStyle, secondaryStyles } = pickStylingAttributes(item.fashionAttributes)
    if (primaryStyle === 'street') return 1.5
    if (secondaryStyles?.includes('street')) return 1
  }
  const text = item.name + ' ' + (item.subcategory ?? '')
  return /후드|맨투맨|카고|조거|배기|와이드\s*(?:데님|진|청바지)|스니커즈|봄버|바시티/.test(text) ? 0.8 : 0
}

/** 격식·명도·스타일을 개별 의류 점수에 반영한다. */
function getRequestScore(item: StyleRuleItem, request: OutfitRequestPreferences, temperature?: number) {
  const { brightness } = request
  const formality = getOccasionScore(item, request)
  const lightness = brightness && item.category !== 'shoes' && item.category !== 'accessory'
    ? getItemLightness(item) : undefined
  const shade = lightness === undefined ? 0 : brightness === 'lighter' ? lightness : 1 - lightness
  const style = request.mood === 'masculine' ? getMannishStyleScore(item)
    : request.mood === 'street' ? getStreetStyleScore(item) : 0
  // 출근 등 기존 목적 점수를 유지한다. 추운 날에는 얇은 겉옷이 보온성 있는 후보를 밀어내지 않게 한다.
  const feature = request.comfortPreferred && getComfortFeature(item)
  const comfort = !feature || (feature === 'outer' && temperature !== undefined && temperature < 5)
    ? 0 : item.category === 'shoes' ? 1.4 : 1
  return (formality + shade + style + comfort) * 4
}

const layerRoles = new Set(['base', 'mid', 'outer', 'single', 'unknown'])
const silhouettes = new Set(['slim', 'regular', 'relaxed', 'oversized', 'unknown'])
const patterns = new Set(['solid', 'stripe', 'check', 'graphic', 'floral', 'other', 'unknown'])
const materials = new Set(['cotton', 'denim', 'knit', 'wool', 'leather', 'linen', 'synthetic', 'other', 'unknown'])
const textures = new Set<FashionTexture>(['smooth', 'twill', 'corduroy', 'ribbed', 'cableKnit', 'fuzzy', 'boucle', 'quilted', 'suede', 'glossy', 'distressed', 'other', 'unknown'])
const warmthLevels = new Set(['light', 'medium', 'heavy', 'unknown'])

function includesCategory(item: StyleRuleItem, category: ClothingCategory) {
  return item.category === category || item.additionalCategories?.includes(category) === true
}

/** 직전 추천의 아우터만 후보에서 제외한다. 사용자가 고른 기준 옷은 제외 목록에 있어도 유지한다. */
export function excludeOuterItems<T extends StyleRuleItem>(
  items: T[],
  excludedItemIds: Iterable<string>,
  baseItemId?: string,
) {
  const excludedIdSet = new Set(excludedItemIds)
  return items.filter(
    (item) =>
      item.id === baseItemId ||
      !(excludedIdSet.has(item.id) && includesCategory(item, 'outer')),
  )
}

function inferFashionAttributes(item: StyleRuleItem): FashionItemAttributes {
  const text = `${item.name} ${item.subcategory ?? ''}`.toLocaleLowerCase()
  const layerRole =
    item.category === 'outer'
      ? 'outer'
      : item.category === 'midlayer'
        ? 'mid'
        : item.category === 'top'
          ? 'base'
          : includesCategory(item, 'outer')
            ? 'outer'
            : includesCategory(item, 'midlayer')
              ? 'mid'
              : includesCategory(item, 'top')
                ? 'base'
                : 'single'
  const silhouette = text.includes('오버핏')
    ? 'oversized'
    : text.includes('와이드') || text.includes('루즈')
      ? 'relaxed'
      : text.includes('슬림') || text.includes('스키니')
        ? 'slim'
        : 'regular'
  const pattern = text.includes('체크')
    ? 'check'
    : text.includes('스트라이프') || text.includes('줄무늬')
      ? 'stripe'
      : text.includes('그래픽') || text.includes('프린트')
        ? 'graphic'
        : item.colorMode === 'solid'
          ? 'solid'
          : item.colorMode === 'patterned' || item.colorMode === 'multicolor'
            ? 'other'
            : 'unknown'
  const material = text.includes('데님') || text.includes('청바지')
    ? 'denim'
    : text.includes('니트') || text.includes('가디건')
      ? 'knit'
      : text.includes('레더') || text.includes('가죽')
        ? 'leather'
        : text.includes('울') || text.includes('코트')
          ? 'wool'
          : text.includes('린넨')
            ? 'linen'
            : 'unknown'
  const texture: FashionTexture = text.includes('코듀로이') || text.includes('골덴')
    ? 'corduroy'
    : text.includes('트윌') || text.includes('능직')
      ? 'twill'
      : text.includes('골지')
        ? 'ribbed'
        : text.includes('케이블') || text.includes('꽈배기')
          ? 'cableKnit'
          : text.includes('부클') || text.includes('뽀글')
            ? 'boucle'
            : text.includes('퀼팅') || text.includes('누빔')
              ? 'quilted'
              : text.includes('스웨이드')
                ? 'suede'
                : text.includes('워싱')
                  ? 'distressed'
                  : 'unknown'
  const warmth = text.includes('패딩') || text.includes('코트')
    ? 'heavy'
    : text.includes('민소매') || text.includes('반팔') || text.includes('샌들')
      ? 'light'
      : 'medium'
  const formality = text.includes('구두') || text.includes('블레이저') || text.includes('슬랙스')
    ? 0.88
    : text.includes('로퍼') || text.includes('셔츠') || text.includes('코트')
      ? 0.7
      : text.includes('후드') || text.includes('조거') || text.includes('스니커즈')
        ? 0.15
        : 0.4

  return {
    layerRole,
    silhouette,
    pattern,
    material,
    texture,
    warmth,
    formality,
    confidence: 0.35,
  }
}

/** 저장된 관찰 속성을 읽으며, 누락되거나 유효하지 않으면 옷 이름·종류·색 구성으로 보조 추정한다. */
export function getFashionAttributes(item: StyleRuleItem): FashionItemAttributes {
  if (!item.fashionAttributes || typeof item.fashionAttributes !== 'object') {
    return inferFashionAttributes(item)
  }
  const value = item.fashionAttributes as Partial<FashionItemAttributes>
  if (
    typeof value.layerRole !== 'string' || !layerRoles.has(value.layerRole) ||
    typeof value.silhouette !== 'string' || !silhouettes.has(value.silhouette) ||
    typeof value.pattern !== 'string' || !patterns.has(value.pattern) ||
    typeof value.material !== 'string' || !materials.has(value.material) ||
    (value.texture !== undefined &&
      (typeof value.texture !== 'string' || !textures.has(value.texture))) ||
    typeof value.warmth !== 'string' || !warmthLevels.has(value.warmth) ||
    typeof value.formality !== 'number' || value.formality < 0 || value.formality > 1 ||
    typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1
  ) {
    return inferFashionAttributes(item)
  }

  const inferred = inferFashionAttributes(item)
  return {
    layerRole:
      item.category === 'outer'
        ? 'outer'
        : item.category === 'midlayer'
          ? 'mid'
          : item.category === 'top' && value.layerRole === 'outer'
            ? 'base'
            : value.layerRole,
    silhouette: value.silhouette,
    pattern: value.pattern,
    material: value.material,
    texture: value.texture ?? inferred.texture,
    warmth: value.warmth,
    formality: value.formality,
    confidence: value.confidence ?? inferred.confidence,
  }
}

function getRotationScore(item: StyleRuleItem) {
  const lastWornAt = item.lastWornAt?.getTime() ?? 0
  const daysSinceWorn = lastWornAt
    ? Math.floor((Date.now() - lastWornAt) / (24 * 60 * 60 * 1000))
    : 30
  return Math.min(Math.max(daysSinceWorn, 0), 30) / 15 - Math.min(item.wearCount, 10) / 10
}

/**
 * 비슷한 기온의 체감 기록으로 역할별 후보를 정렬한다. 완성 코디는 상체 목표 범위로 별도 평가한다.
 * 신발·액세서리는 제외한다. 실제 날씨의 후보 제외 규칙은 바꾸지 않는다.
 * 한 기록의 영향은 체감 이력 서비스에서 줄이며, 이 점수도 최대 6점으로 제한한다.
 */
function getThermalPreferenceScore<T extends StyleRuleItem>(items: T[], context?: ThermalRecommendationContext) {
  if (!context || context.direction === 'neutral' || !Number.isFinite(context.strength)) return 0
  const warmth = items.reduce((total, item) => {
    const isUpper = ['top', 'dress', 'midlayer', 'outer'].some((category) => includesCategory(item, category as ClothingCategory))
    const weight = isUpper ? 1 : includesCategory(item, 'bottom') ? 0.5 : 0
    const level = getFashionAttributes(item).warmth
    const points = level === 'heavy' ? 2 : level === 'medium' ? 1 : 0
    return total + (points + 0.5) * weight
  }, 0)
  const score = Math.min(6, Math.max(0, Math.min(0.6, context.strength)) * 2.5 * warmth)
  return context.direction === 'warmer' ? score : -score
}

/**
 * 상의·겉옷과 하의의 실제 실루엣을 비교해 볼륨 균형을 보조 평가한다.
 * 같은 핏이나 기본 핏을 포함한 조합, 여유로운 옷과 슬림한 옷의 조합에 가점을 준다.
 * unknown은 판단에서 제외하고 분석 확신도가 낮으면 가점을 줄이며 어떤 실루엣도 추천 후보에서 금지하지 않는다.
 */
function getSilhouetteBalanceScore<T extends StyleRuleItem>(items: T[]) {
  const upperItems = items.filter((item) =>
    ['top', 'midlayer', 'outer'].some((category) =>
      includesCategory(item, category as ClothingCategory),
    ),
  )
  const bottom = items.find((item) => includesCategory(item, 'bottom'))
  if (!bottom || upperItems.length === 0) return 0
  const bottomAttributes = getFashionAttributes(bottom)
  const bottomShape = bottomAttributes.silhouette
  const scores = upperItems.flatMap((item) => {
    const upperAttributes = getFashionAttributes(item)
    const upperShape = upperAttributes.silhouette
    const confidence = Math.min(upperAttributes.confidence, bottomAttributes.confidence)
    if (upperShape === 'unknown' || bottomShape === 'unknown') return []
    if (upperShape === bottomShape || [upperShape, bottomShape].includes('regular')) return [confidence]
    if ([upperShape, bottomShape].includes('slim')) return [1.5 * confidence]
    return [0.5 * confidence]
  })
  return scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0
}

function isOuterLayer(item: StyleRuleItem) {
  return (
    includesCategory(item, 'outer') ||
    getFashionAttributes(item).layerRole === 'outer'
  )
}

function isMidLayer(item: StyleRuleItem) {
  return (
    includesCategory(item, 'midlayer') ||
    getFashionAttributes(item).layerRole === 'mid'
  )
}

/** 두꺼운 상의와 집업·칼라 니트는 중간 옷 대신 바로 겉옷을 입도록 한다. 얇은 니트는 겹쳐 입을 수 있다. */
export function isBulkyTop(item: StyleRuleItem) {
  if (!fitsRole(item, 'top')) return false
  const { material, warmth, texture, confidence } = getFashionAttributes(item)
  const text = (item.name + (item.subcategory ?? '')).toLowerCase().replace(/\s+/g, '')
  if (/두꺼|두툼|도톰|헤비게이지|청키/.test(text)) return true
  if (warmth === 'light' || /얇은|썸머|여름용/.test(text)) return false
  if (warmth === 'heavy') return true
  if (material !== 'knit' && !/니트|스웨터|knit|sweater/.test(text)) return false
  if (/집업|지퍼|하프집|반집|카라|칼라|zip|collar/.test(text)) return true
  const detail = item.fashionAttributes as Partial<FashionItemAttributes> | null
  return confidence >= 0.6 && (detail?.frontOpeningStyle === 'halfZip' || detail?.frontOpeningStyle === 'zipper' ||
    detail?.necklineStyle === 'collar' || texture === 'cableKnit' || texture === 'boucle' || texture === 'fuzzy')
}

function isInsulatingGarment(item: StyleRuleItem) {
  const { material, warmth } = getFashionAttributes(item)
  const text = `${item.name} ${item.subcategory ?? ''}`.toLocaleLowerCase()
  const hasInsulatingDetail = [
    '니트',
    '스웨터',
    '맨투맨',
    '후드',
    '기모',
    '플리스',
    '터틀넥',
    '목폴라',
  ].some((keyword) => text.includes(keyword))

  return (
    material === 'wool' ||
    ((material === 'knit' || hasInsulatingDetail) && warmth !== 'light')
  )
}

function isWeatherCompatibleCombination<T extends StyleRuleItem>(
  items: T[],
  apparentTemperatureC: number,
  baseItemId?: string,
) {
  const optionalItems = items.filter((item) => item.id !== baseItemId)
  const optionalLayers = optionalItems.filter(
    (item) => isOuterLayer(item) || isMidLayer(item),
  )

  if (apparentTemperatureC >= 23) {
    return (
      optionalLayers.length === 0 &&
      optionalItems.every((item) => {
        const { material, warmth } = getFashionAttributes(item)
        return (
          warmth !== 'heavy' &&
          material !== 'wool' &&
          !isInsulatingGarment(item)
        )
      })
    )
  }
  if (apparentTemperatureC >= 20) {
    return (
      optionalLayers.length === 0 &&
      optionalItems.every((item) => {
        const { material, warmth } = getFashionAttributes(item)
        return (
          warmth !== 'heavy' &&
          material !== 'wool' &&
          !isInsulatingGarment(item)
        )
      })
    )
  }
  if (apparentTemperatureC >= 12) {
    return optionalItems.every(
      (item) => getFashionAttributes(item).warmth !== 'heavy',
    )
  }
  return true
}

/** 생성 순서는 상의 또는 원피스가 먼저다. 겸용 옷 한 벌은 가능한 두 역할 중 목표에 가까운 쪽으로 한 번만 센다. */
function evaluateLayers(items: StyleRuleItem[], temperature: number, context?: ThermalRecommendationContext, chat = false) {
  const base = garmentWarmth(getFashionAttributes(items[0]))
  const layers = items.slice(1).filter((item) => isOuterLayer(item) || isMidLayer(item))
  const last = layers.at(-1)
  const middle = layers.length > 1 ? garmentWarmth(getFashionAttributes(layers[0])) : 0
  if (!last) return warmthFit(temperature, base, 0, 0, context)

  const attributes = getFashionAttributes(last)
  const points = garmentWarmth(attributes)
  // 추운 날 두께를 모르는 일반 재킷은 겉옷 가점으로 목표 보온을 채우지 않는다.
  // 대안이 없거나 사용자가 고정했다면 기존 최저 감점 규칙으로 선택할 수 있다.
  const uncertain = chat && temperature < 9 && (attributes.confidence < 0.6 || attributes.warmth === 'unknown') &&
    attributes.warmth !== 'heavy' && !isInsulatingGarment(last)
  const asOuter = warmthFit(temperature, base, middle, points + (uncertain ? 0 : 1), context)
  if (middle || !isMidLayer(last)) return asOuter
  const asMiddle = warmthFit(temperature, base, points, 0, context)
  return isOuterLayer(last) && asOuter.penalty < asMiddle.penalty ? asOuter : asMiddle
}

/** 한 요청 안에서 여러 조합이 공유하는 의류 쌍의 배색 점수만 재사용한다. */
function createPairScorer() {
  const cache = new Map<StyleRuleItem, Map<StyleRuleItem, number>>()
  return (left: StyleRuleItem, right: StyleRuleItem) => {
    let row = cache.get(left)
    if (!row) {
      row = new Map()
      cache.set(left, row)
    }
    const previous = row.get(right)
    if (previous !== undefined) return previous
    const score = getColorHarmonyScore(left, right)
    row.set(right, score)
    return score
  }
}

function scoreCombination<T extends StyleRuleItem>(
  items: T[],
  season: Season,
  apparentTemperatureC?: number,
  colorScheme: TodayOutfitColorScheme = 'auto',
  weatherScore?: number,
  pairScore: (left: T, right: T) => number = getColorHarmonyScore,
) {
  const pairs: Array<[T, T]> = []
  items.forEach((item, index) => {
    items.slice(index + 1).forEach((other) => pairs.push([item, other]))
  })
  const averageColor =
    pairs.length > 0
      ? pairs.reduce(
          (sum, [left, right]) => sum + pairScore(left, right),
          0,
        ) /
        pairs.length
      : 0
  const averageRotation =
    items.reduce((sum, item) => sum + getRotationScore(item), 0) / items.length
  const hasShoes = items.some((item) => includesCategory(item, 'shoes'))
  const hasOuter = items.some(isOuterLayer)
  const patternedCount = items.filter((item) => {
    const pattern = getFashionAttributes(item).pattern
    return pattern !== 'solid' && pattern !== 'unknown'
  }).length
  const patternPenalty = patternedCount > 1 ? (patternedCount - 1) * 1.5 : 0
  const summerWarmthPenalty =
    apparentTemperatureC === undefined && season === 'summer'
      ? items.filter((item) => getFashionAttributes(item).warmth === 'heavy').length * 4
      : 0
  const layerScore =
    apparentTemperatureC === undefined
      ? hasOuter && (season === 'autumn' || season === 'winter')
        ? 1.5
        : 0
      : weatherScore ?? 0

  return (
    averageColor * 2.5 +
    getSilhouetteBalanceScore(items) * 1.5 +
    averageRotation +
    (hasShoes ? 2 : 0) +
    layerScore -
    patternPenalty -
    summerWarmthPenalty +
    (colorScheme === 'auto' ? 0 : getColorSchemeFitScore(items, colorScheme) * 4)
  )
}

/**
 * 각 역할의 후보를 색 궁합·최근 착용과 개인 체감 보정으로 정렬한다. 대화는 역할별 한도를 사용한다.
 * 기준 옷이 있으면 그 옷과의 색 궁합을, 없으면 다른 종류 옷과의 평균 궁합을 비교한다.
 * 기준 옷은 점수와 무관하게 맨 앞에 두어 후보 제한으로 빠지지 않게 한다.
 * 자동 추천은 상위 6개를 유지하고 남은 후보의 최고 점수와 비슷한 다른 색 계열을 최대 두 벌 남긴다.
 * 색감을 선택했다면 기본 순위 4개와 다른 역할의 옷과 색 조합을 이루는 후보 최대 4개를 함께 남긴다.
 * 기준 옷이 있으면 제한된 후보 안에 그 옷과 색감이 맞는 옷을 먼저 포함한다.
 * 재추천에서는 기존 색 후보에 최근 덜 나온 옷을 최대 네 벌 추가한다.
 */
function sortPool<T extends StyleRuleItem>(
  items: T[],
  wardrobeItems: T[],
  baseItemId?: string,
  colorScheme: TodayOutfitColorScheme = 'auto',
  thermalContext?: ThermalRecommendationContext,
  repeatRanks?: ReadonlyMap<string, number>,
  pinned: ReadonlySet<string> = new Set(),
  requestScores?: ReadonlyMap<string, number>,
  colorMatches?: ReadonlySet<string>,
  candidateMatches?: ReadonlySet<string>,
  chatLimit?: number,
) {
  const baseItem = wardrobeItems.find((item) => item.id === baseItemId)
  const colorScores = new Map<string, number>()
  const scores = new Map(items.map((item) => {
    const partners = baseItem && baseItem.id !== item.id
      ? [baseItem]
      : wardrobeItems.filter((other) => other.id !== item.id && other.category !== item.category)
    const colorScore = partners.length > 0
      ? partners.reduce((sum, partner) => sum + getColorHarmonyScore(item, partner), 0) / partners.length
      : 0
    colorScores.set(item.id, colorScore)
    const score = colorScore + getRotationScore(item) + getThermalPreferenceScore([item], thermalContext)
    return [item.id, score + (requestScores?.get(item.id) ?? 0)]
  }))
  const sorted = [...items]
    .sort((left, right) =>
      Number(right.id === baseItemId) - Number(left.id === baseItemId) ||
      Number(pinned.has(right.id)) - Number(pinned.has(left.id)) ||
      (candidateMatches ? Number(candidateMatches.has(right.id)) - Number(candidateMatches.has(left.id)) : 0) ||
      (colorMatches ? Number(colorMatches.has(right.id)) - Number(colorMatches.has(left.id)) : 0) ||
      scores.get(right.id)! - scores.get(left.id)!,
    )
  // 기존 색·궁합 후보 외에 최근에 덜 나온 옷도 남겨 조합별로 비교한다.
  const freshItems = repeatRanks?.size
    ? [...sorted].sort((left, right) => (repeatRanks.get(left.id) ?? 0) - (repeatRanks.get(right.id) ?? 0)).slice(0, 4)
    : []
  if (chatLimit && colorScheme === 'auto') {
    return selectChatRoleItems(sorted, chatLimit, pinned,
      item => Boolean(candidateMatches?.has(item.id) || colorMatches?.has(item.id)), freshItems,
      item => {
        const { silhouette, warmth, confidence } = getFashionAttributes(item)
        const observed = confidence >= 0.6 ? pickStylingAttributes(item.fashionAttributes) : undefined
        return JSON.stringify([item.subcategory, observed?.designType, observed?.primaryStyle,
          getColorPaletteKey([item]), silhouette, warmth])
      })
  }
  if (colorScheme === 'auto') {
    const baseline = sorted.slice(0, 6)
    const families = new Set(baseline.map((item) => getColorPaletteKey([item])))
    const remaining = sorted.slice(6)
    while (baseline.length < 8 && remaining.length) {
      const best = remaining[0]
      const diverseIndex = remaining.findIndex((item) => {
        const family = getColorPaletteKey([item])
        return scores.get(item.id)! >= scores.get(best.id)! - 0.35 &&
          colorScores.get(item.id)! >= colorScores.get(best.id)! - 0.35 && family !== null && !families.has(family)
      })
      const [item] = remaining.splice(Math.max(0, diverseIndex), 1)
      baseline.push(item)
      families.add(getColorPaletteKey([item]))
    }
    return [...new Set([...baseline, ...freshItems])]
  }

  // 색감에 맞는 옷이 일반 색 궁합 순위에서 밀려도 역할별 후보 8개 안에 남긴다.
  const baseline = sorted.slice(0, 4)
  const baselineIds = new Set(baseline.map((item) => item.id))
  const fitWithBase = (item: T) => baseItem && baseItem.category !== item.category
    ? getColorSchemeFitScore([item, baseItem], colorScheme)
    : 0
  const matching = sorted.filter((item) => !baselineIds.has(item.id) && wardrobeItems.some(
    (partner) => partner.id !== item.id &&
      partner.category !== item.category &&
      getColorSchemeFitScore([item, partner], colorScheme) > 0,
  )).sort((left, right) => fitWithBase(right) - fitWithBase(left))
  if (chatLimit) {
    const priority = sorted.filter(item => pinned.has(item.id) || candidateMatches?.has(item.id) || colorMatches?.has(item.id))
    return [...new Set([...priority, ...matching, ...freshItems, ...sorted])].slice(0, chatLimit)
  }
  const balanced = [...new Set([...baseline, ...matching.slice(0, 4), ...sorted])].slice(0, 8)
  return [...new Set([...balanced, ...freshItems])]
}

/** 기존 겉옷·아이템 순환을 유지하고 자동 추천에서 비슷한 점수의 다른 주요 옷 색 구성을 우선한다. */
function selectDiverseCombinations<T extends StyleRuleItem>(
  combinations: OutfitCombination<T>[],
  limit: number,
  diversifyColors: boolean,
  candidateMatches?: ReadonlySet<string>,
) {
  const groups = new Map<string, OutfitCombination<T>[]>()
  const itemUsage = new Map<string, number>()
  const usedPalettes = new Set<string>()
  const palettes = new Map(combinations.map((combination) => [combination, diversifyColors
    ? getColorPaletteKey(combination.items.filter((item) => item.category !== 'shoes' && item.category !== 'accessory'))
    : null]))

  combinations.forEach((combination) => {
    const outerIds = combination.items
      .filter(
        (item) =>
          includesCategory(item, 'outer') ||
          getFashionAttributes(item).layerRole === 'outer',
      )
      .map((item) => item.id)
      .sort()
    // 같은 조건의 여러 옷 중 한 벌이 반복되어 모델에 다른 후보가 전달되지 않는 일을 막는다.
    const matched = candidateMatches && combination.items.find(item => candidateMatches.has(item.id))
    const key = matched?.id ?? (outerIds.length > 0 ? outerIds.join(':') : 'without-outer')
    const group = groups.get(key) ?? []
    group.push(combination)
    groups.set(key, group)
  })

  const getReusePenalty = (combination: OutfitCombination<T>) =>
    combination.items.reduce((penalty, item) => {
      const usage = itemUsage.get(item.id) ?? 0
      const category = item.category
      const weight =
        category === 'top'
          ? 4
          : category === 'bottom'
            ? 3.5
            : category === 'outer' || category === 'dress'
              ? 4
              : category === 'midlayer'
                ? 3
                : category === 'shoes'
                  ? 2
                  : 1
      return penalty + usage * weight
    }, 0)

  const takeBestAvailable = (group: OutfitCombination<T>[]) => {
    let bestIndex = 0
    let bestAdjustedScore = Number.NEGATIVE_INFINITY

    group.forEach((combination, index) => {
      const palette = palettes.get(combination)
      // 색 구성 차이는 아이템 순환을 반영한 점수의 0.5 이내 차이만 보완한다. 미확인 색에는 적용하지 않는다.
      const colorBonus = usedPalettes.size && palette && !usedPalettes.has(palette) ? 0.5 : 0
      const adjustedScore = combination.score - getReusePenalty(combination) + colorBonus
      if (adjustedScore > bestAdjustedScore) {
        bestIndex = index
        bestAdjustedScore = adjustedScore
      }
    })

    const [combination] = group.splice(bestIndex, 1)
    return combination
  }

  const selected: OutfitCombination<T>[] = []
  while (selected.length < limit) {
    let added = false
    for (const group of groups.values()) {
      const combination = takeBestAvailable(group)
      if (!combination) continue
      selected.push(combination)
      const palette = palettes.get(combination)
      if (palette) usedPalettes.add(palette)
      combination.items.forEach((item) => {
        itemUsage.set(item.id, (itemUsage.get(item.id) ?? 0) + 1)
      })
      added = true
      if (selected.length === limit) break
    }
    if (!added) break
  }

  return selected
}

/** 다양한 아우터를 보충한 뒤에도 같은 보온 기준으로 최종 선택 범위를 제한한다. */
export function preferWarmthFits<T extends OutfitCombination<StyleRuleItem>>(combinations: T[]) {
  const best = combinations.reduce((min, outfit) => Math.min(min, outfit.warmthPenalty), Infinity)
  const limit = best + 0.5
  return combinations.every((outfit) => outfit.warmthPenalty <= limit)
    ? combinations : combinations.filter((outfit) => outfit.warmthPenalty <= limit)
}

/** 신발·액세서리를 제외한 핵심 옷 구성을 중복 판정과 후보 수에 사용한다. */
export function getCoreCombinationKey(items: StyleRuleItem[]) {
  return JSON.stringify(items.filter(({ category }) => category !== 'shoes' && category !== 'accessory').map(({ id }) => id).sort())
}

interface OutfitRepeatPreferences {
  footwearRanks: ReadonlyMap<string, number>
  coreUsage: ReadonlyMap<string, number>
  recentPalettes?: StyleRuleItem[][]
}

/** 체감 영하 10도 이하에서 보온성 있는 겉옷과 안쪽 레이어를 함께 갖춘 조합을 우선한다. */
function getSevereColdLayerRank(items: StyleRuleItem[], apparentTemperatureC?: number) {
  if (apparentTemperatureC === undefined || apparentTemperatureC > -10) return 0
  const outer = items.find((item) => item.category === 'outer') ?? items.find(isOuterLayer)
  if (!outer) return 3
  const insulatedOuter = getFashionAttributes(outer).warmth === 'heavy' || isInsulatingGarment(outer)
  const warmInner = items.some((item) => item !== outer &&
    (includesCategory(item, 'top') || isMidLayer(item) || includesCategory(item, 'dress')) &&
    (getFashionAttributes(item).warmth === 'heavy' || isInsulatingGarment(item)))
  if (insulatedOuter && warmInner) return 0
  return insulatedOuter || warmInner ? 1 : 2
}

/** 신발·소품만 바꾼 코디의 반복을 막고, 상의·하의가 달라지는 조합을 신발 교체보다 먼저 고려한다. */
export function getOutfitReuseRank(items: StyleRuleItem[], preferences: OutfitRepeatPreferences) {
  const main = items.reduce((total, { id }) => total + (preferences.coreUsage.get(id) ?? 0), 0)
  const shoes = Math.max(0, ...items.map(({ id }) => preferences.footwearRanks.get(id) ?? 0))
  return main * (preferences.footwearRanks.size + 1) + shoes
}

const outfitRoles = ['top', 'bottom', 'dress', 'midlayer', 'outer', 'shoes', 'accessory'] as const
type OutfitRole = typeof outfitRoles[number]

export function fitsRole(item: StyleRuleItem, role: OutfitRole) {
  if (role === 'outer') return isOuterLayer(item)
  if (role === 'midlayer') return isMidLayer(item)
  if (role === 'top') {
    const layer = getFashionAttributes(item).layerRole
    return includesCategory(item, role) && layer !== 'outer' && layer !== 'mid'
  }
  return includesCategory(item, role)
}

/**
 * 최대 다섯 벌의 기존 코디에서 그대로 입을 옷의 역할과 한 벌을 바꿀 수 있는 자리를 찾는다.
 * 겸용 옷은 주 분류를 우선하되 다른 옷과 역할이 겹치면 가능한 배치를 다시 찾는다.
 * 보온 계산에 필요한 이너 → 중간 옷 → 겉옷 순서도 여기서 복원한다.
 */
export function resolveReplacementSlot<T extends StyleRuleItem>(items: T[], targetItemId: string) {
  const slots = new Map<OutfitRole, T>()
  const assign = (index: number): boolean => {
    if (index === items.length) {
      return slots.has('dress')
        ? !slots.has('top') && !slots.has('bottom') && !slots.has('midlayer')
        : slots.has('top') && slots.has('bottom')
    }
    const item = items[index]
    const roles = outfitRoles.filter(role => fitsRole(item, role))
    roles.sort((a, b) => Number(b === item.category) - Number(a === item.category))
    for (const role of roles) {
      if (slots.has(role)) continue
      slots.set(role, item)
      if (assign(index + 1)) return true
      slots.delete(role)
    }
    return false
  }
  if (items.length > 5 || !assign(0)) return null
  const roles = outfitRoles.filter(role => slots.has(role))
  const current = roles.map(role => slots.get(role)!)
  const index = current.findIndex(item => item.id === targetItemId)
  if (index < 0) return null
  const role = roles[index]
  const allowedRoles = [role]
  // 겸용 옷만 걸쳤다면 중간 옷과 겉옷 어느 쪽으로도 보온을 맞출 수 있다.
  // 다른 옷이 이미 차지한 자리는 유지하고 원피스에는 겉옷만 허용한다.
  if (!slots.has('dress') && (role === 'midlayer' || role === 'outer')) {
    const other = role === 'midlayer' ? 'outer' : 'midlayer'
    if (!slots.has(other) && fitsRole(current[index], other)) allowedRoles.push(other)
  }
  return { current, index, allowedRoles }
}

/**
 * 이너와 하의 또는 원피스를 갖춘 옷장 조합을 만들고 색·핏 균형·레이어·착용 기록으로 정렬한다.
 * 계절은 겉옷과 두께 평가에 사용하고, 기온이 있으면 더운 날의 보온성 옷을 후보에서 제외한다.
 * baseItemId가 있으면 모든 결과에 포함하며 함께 입을 기본 구성이 없으면 빈 배열을 반환한다.
 * 한파에는 가능한 최고 보온 단계로 제한한 뒤 본 코디를 제외한다.
 * 일반 추천은 최대 18개 조합을 반환한다. 채팅은 조합 수 대신 요청 범위에 따라 의류 수를 제한한다.
 * 교체는 한 벌만 바꿀 수 있는 후보를 전체 옷장에서 찾아 기존 코디와 함께 평가하며 모델용 후보 상한을 적용하지 않는다.
 * 대화의 필수 색감은 충족하지 못하면 빈 결과를 반환하며, 그 외 요청은 일반 배색으로 돌아간다.
 */
export function buildOutfitCombinations<T extends StyleRuleItem>(
  items: T[],
  season: Season,
  baseItemId?: string,
  apparentTemperatureC?: number,
  colorScheme: TodayOutfitColorScheme = 'auto',
  thermalContext?: ThermalRecommendationContext,
  excludedOutfitKeys?: ReadonlySet<string>,
  repeats?: OutfitRepeatPreferences,
  request?: OutfitRequestPreferences,
  chat = false,
  replacement?: { current: T[]; index: number; allowedRoles: OutfitRole[] },
) {
  if (baseItemId !== undefined && !items.some((item) => item.id === baseItemId)) {
    return []
  }
  const footwearRanks = repeats?.footwearRanks
  const pinned = new Set(request?.requiredItemIds)
  if (baseItemId !== undefined) pinned.add(baseItemId)
  // 기온에 맞지 않는 옷을 후보 제한 전에 제외해, 착용 가능한 옷이 8개 제한 아래로 밀리지 않게 한다.
  const availableItems = apparentTemperatureC === undefined
    ? items
    : items.filter((item) => isWeatherCompatibleCombination([item], apparentTemperatureC, baseItemId))
  for (const id of pinned) if (!availableItems.some(item => item.id === id)) return []
  const candidateMatches = request?.candidateItemIds && new Set(request.candidateItemIds)
  if (candidateMatches && !availableItems.some(item => candidateMatches.has(item.id))) return []
  // 색만 지정한 경우 한 벌을 고정하지 않고, 해당 색 의류를 포함한 조합끼리 비교한다.
  const colorMatches = request?.preferredColorItemIds && new Set(request.preferredColorItemIds)
  if (colorMatches) {
    for (const item of availableItems) {
      if (item.category === 'shoes' || item.category === 'accessory') colorMatches.delete(item.id)
    }
    if (!availableItems.some(item => colorMatches.has(item.id))) return []
  }
  const requestScores = request && (request.occasion || request.cleanPreferred || request.brightness || request.mood || request.comfortPreferred || colorMatches)
    ? new Map(availableItems.map(item => [item.id, getRequestScore(item, request, apparentTemperatureC) + (colorMatches?.has(item.id) ? 4 : 0)]))
    : undefined
  const bulkyTops = new Set(availableItems.filter(isBulkyTop))
  const combinations = new Map<string, T[]>()
  let warmestRank = Number.POSITIVE_INFINITY

  const push = (selectedItems: T[]) => {
    // 생성·교체 모두 상의와 하의 다음에 중간 옷, 겉옷 순으로 전달한다. 겸용 겉옷 한 벌은 유지한다.
    if (bulkyTops.has(selectedItems[0])) {
      const layer = selectedItems[2]
      if (layer && isMidLayer(layer) && (layer.category !== 'outer' || selectedItems.slice(3).some(isOuterLayer))) return
    }
    if (candidateMatches && !selectedItems.some(item => candidateMatches.has(item.id))) return
    if (colorMatches && !selectedItems.some(item => colorMatches.has(item.id))) return
    for (const id of pinned) if (!selectedItems.some((item) => item.id === id)) return
    const uniqueItems = [...new Map(selectedItems.map((item) => [item.id, item])).values()]
    if (uniqueItems.length !== selectedItems.length || uniqueItems.length > 5) return
    if (apparentTemperatureC !== undefined &&
      !isWeatherCompatibleCombination(uniqueItems, apparentTemperatureC, baseItemId)) return
    // 한파에는 본 코디를 제외하기 전에 최상 보온 단계부터 정한다. 후보가 소진돼도 더 얇은 옷으로 내려가지 않는다.
    const coldRank = getSevereColdLayerRank(uniqueItems, apparentTemperatureC)
    if (coldRank > warmestRank) return
    if (coldRank < warmestRank) {
      warmestRank = coldRank
      combinations.clear()
    }
    // 신발·액세서리만 바꾼 조합도 같은 코디로 보고 순위를 매기기 전에 제외한다.
    if (excludedOutfitKeys?.size && excludedOutfitKeys.has(getCoreCombinationKey(uniqueItems))) return
    const key = uniqueItems.map((item) => item.id).sort().join(':')
    combinations.set(key, uniqueItems)
  }

  if (replacement) {
    const { current, index, allowedRoles } = replacement
    // 그대로 입을 옷도 계절·보류·제외·기온 검사를 통과해야 한다.
    if (current.some((item, i) => i !== index && !availableItems.includes(item))) return []
    for (const candidate of availableItems) {
      if (!allowedRoles.some(role => fitsRole(candidate, role))) continue
      const selected = [...current]
      selected[index] = candidate
      push(selected)
    }
  } else {
    // 역할별 후보 수를 제한하기 전에 사용자가 고정한 옷을 앞에 둔다.
    const pool = (role: OutfitRole, ranks?: ReadonlyMap<string, number>) =>
      sortPool(availableItems.filter(item => fitsRole(item, role)), availableItems, baseItemId, colorScheme, thermalContext,
        ranks, pinned, requestScores, colorMatches, candidateMatches, chat ? chatRoleLimits[role] : undefined)
    const tops = pool('top', repeats?.coreUsage)
    const bottoms = pool('bottom', repeats?.coreUsage)
    const dresses = pool('dress', repeats?.coreUsage)
    const midlayers = pool('midlayer')
    const outers = pool('outer')
    const shoes = pool('shoes', footwearRanks)
    const accessories = pool('accessory')
    const matchingAccessories = candidateMatches && accessories.filter(item => candidateMatches.has(item.id)).slice(0, 3)

    const withShoes = (core: T[]) => {
      if (shoes.length === 0) return [core]
      const rankedShoes = [...shoes].sort((left, right) =>
        Number(pinned.has(right.id)) - Number(pinned.has(left.id)) ||
        (candidateMatches ? Number(candidateMatches.has(right.id)) - Number(candidateMatches.has(left.id)) : 0) ||
        (colorScheme === 'auto' ? 0 : getColorSchemeFitScore([...core, right], colorScheme) -
          getColorSchemeFitScore([...core, left], colorScheme)) ||
        (footwearRanks?.get(left.id) ?? 0) - (footwearRanks?.get(right.id) ?? 0),
      )
      // 필수 배색을 깨는 신발밖에 없으면 의류만으로도 조합한다. 고정 신발을 뺀 조합은 push에서 거절한다.
      const variants = rankedShoes.slice(0, chat ? chatRoleLimits.shoes : 3).map((item) => [...core, item])
      if (request?.strictColorScheme && colorScheme !== 'auto' &&
          !variants.some(items => getColorSchemeFitScore(items, colorScheme))) variants.push(core)
      return variants
    }

    const pushCore = (core: T[]) => {
      withShoes(core).forEach((selected) => {
        push(selected)
        if (selected.length >= 5 || accessories.length === 0) return
        if (chat) {
          for (const accessory of accessories) push([...selected, accessory])
          return
        }
        if (matchingAccessories?.length && !selected.some(item => candidateMatches?.has(item.id))) {
          for (const accessory of matchingAccessories) push([...selected, accessory])
          return
        }
        const accessory = colorScheme === 'auto'
          ? accessories[0]
          : [...accessories].sort((left, right) =>
              Number(pinned.has(right.id)) - Number(pinned.has(left.id)) ||
              getColorSchemeFitScore([...selected, right], colorScheme) -
                getColorSchemeFitScore([...selected, left], colorScheme),
            )[0]
        if (accessory) push([...selected, accessory])
      })
    }

    // 보온 평가 전에 후보를 자르면 앞쪽의 두꺼운 카디건 때문에 필요한 얇은 옷을 놓칠 수 있다.
    // 상의마다 기존 네 쌍을 유지하고 범위에 가장 가까운 조합을 최대 두 쌍 보충한다.
    const layerPairs = midlayers.flatMap((mid) => outers.filter((outer) => outer.id !== mid.id).map((outer) => [mid, outer]))
    const defaultPairs = layerPairs.filter(([mid, outer]) => midlayers.indexOf(mid) < 2 && outers.indexOf(outer) < 2)
    const fixedLayer = [...midlayers, ...outers].find((item) => item.id === baseItemId)
    for (const top of tops) {
      const pairs = new Set(defaultPairs)
      if (apparentTemperatureC !== undefined) {
        const closest = layerPairs
          .filter((pair) => !pair.includes(top) && (!fixedLayer || fixedLayer === top || pair.includes(fixedLayer)))
          .map((pair) => ({ pair, fit: evaluateLayers([top, ...pair], apparentTemperatureC, thermalContext, chat) }))
          .sort((a, b) => a.fit.penalty - b.fit.penalty)
        for (const { pair } of closest.slice(0, 2)) pairs.add(pair)
      }
      for (const bottom of bottoms) {
        const base = [top, bottom]
        pushCore(base)

        midlayers.slice(0, chat ? chatRoleLimits.midlayer : 3).forEach((midlayer) => pushCore([...base, midlayer]))
        outers.forEach((outer) => pushCore([...base, outer]))
        pairs.forEach((pair) => pushCore([...base, ...pair]))
      }
    }

    for (const dress of dresses) {
      pushCore([dress])
      outers.forEach((outer) => pushCore([dress, outer]))
    }
  }

  const palettePenalty = createRecentPalettePenalty(colorScheme === 'auto' ? repeats?.recentPalettes ?? [] : [])
  const pairScore = chat ? createPairScorer() : undefined
  const scoredCombinations = [...combinations.values()]
    .map((items) => {
      const fit = apparentTemperatureC === undefined ? undefined : evaluateLayers(items, apparentTemperatureC, thermalContext, chat)
      return {
        id: '',
        items,
        warmthPenalty: fit?.penalty ?? 0,
        score: scoreCombination(items, season, apparentTemperatureC, colorScheme, fit?.score, pairScore) - palettePenalty(items)
          + (requestScores ? items.reduce((sum, item) => sum + requestScores.get(item.id)!, 0) / items.length : 0),
      }
    })
    .sort((left, right) => right.score - left.score)

  const matchingCombinations = colorScheme === 'auto'
    ? scoredCombinations
    : scoredCombinations.filter((combination) =>
        getColorSchemeFitScore(combination.items, colorScheme) > 0,
      )
  // 현재 옷은 보온 비교 기준으로만 사용한다. 같은 옷만 지정 배색에 맞으면 대안은 없는 셈이다.
  const isAlternative = ({ items }: OutfitCombination<T>) =>
    !replacement || items[replacement.index].id !== replacement.current[replacement.index].id
  if (colorScheme !== 'auto' && !matchingCombinations.some(isAlternative)) {
    if (request?.strictColorScheme) return []
    return buildOutfitCombinations(items, season, baseItemId, apparentTemperatureC, 'auto', thermalContext, excludedOutfitKeys, repeats, request, chat, replacement)
  }

  // 보온 차이가 작은 후보끼리만 순환한다. 맞는 옷이 부족하면 가장 가까운 구성부터 쓴다.
  let preferred = preferWarmthFits(matchingCombinations)
  if (replacement) preferred = preferred.filter(isAlternative)
  if (repeats && (repeats.footwearRanks.size || repeats.coreUsage.size)) {
    if (replacement || (chat && (request?.occasion || request?.cleanPreferred))) {
      // 같은 핵심 착장은 이미 제외했다. 최근 사용 순위가 한 단계 다르다는 이유로 다른 신발까지 모두 빼지 않는다.
      const ranks = new Map(preferred.map(option => [option, getOutfitReuseRank(option.items, repeats)]))
      preferred = [...preferred].sort((a, b) => ranks.get(a)! - ranks.get(b)!)
    } else {
      const leastUsedRank = preferred.reduce((best, { items }) =>
        Math.min(best, getOutfitReuseRank(items, repeats)), Number.POSITIVE_INFINITY)
      preferred = preferred.filter(({ items }) => getOutfitReuseRank(items, repeats) === leastUsedRank)
    }
  }
  if (replacement) return preferred
  if (chat) {
    return limitChatWardrobe(preferred, chatItemBudget(pinned.size, request), candidateMatches)
      .map((combination, index) => ({ ...combination, id: `combination-${index + 1}` }))
  }
  const rankedCombinations = selectDiverseCombinations(preferred, 18, colorScheme === 'auto', candidateMatches)
  if (preferred !== matchingCombinations && rankedCombinations.length < 18) {
    const preferredSet = new Set(preferred)
    const remaining = matchingCombinations.filter((combination) => !preferredSet.has(combination))
    rankedCombinations.push(...selectDiverseCombinations(remaining, 18 - rankedCombinations.length, colorScheme === 'auto', candidateMatches))
  }
  return rankedCombinations
    .map((combination, index) => ({
      ...combination,
      id: `combination-${index + 1}`,
    })) satisfies OutfitCombination<T>[]
}
