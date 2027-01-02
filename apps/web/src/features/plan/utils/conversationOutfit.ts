import type { OutfitReplacement, Season, TodayOutfitRecommendation, WardrobeItem, WeatherSnapshot } from '@closet/types'
import { isWardrobeRecommendationPaused } from '@closet/types/wardrobe-preferences'
import { wardrobeItemHasCategory } from '../../closet/utils/wardrobeCategories'
import type { ConversationFilters } from '../api/todayOutfitQueries'
import { matchRequest } from '../components/today-outfit-recommendation/matchRequest'
import { getSeasonForDate } from '../components/today-outfit-recommendation/recommendationFlow'
import { getColorSchemeLabel, type ColorScheme } from '../data/colorSchemes'
import { getKoreaPlannerTomorrow } from './plannerWear'
import { conversationDay, parseConversationIntent } from './conversationIntent'

/** 새 요청과 교체 선택지 모두 사용자가 현재 추천을 허용한 옷만 사용한다. */
export function canSuggestWardrobeItem(item: WardrobeItem, date: string) {
  return !item.archivedAt && item.category && item.category !== 'other' &&
    item.classificationStatus === 'classified' && !isWardrobeRecommendationPaused(item, date)
}

export interface OutfitRequest {
  message: string
  /** 새 맥락의 첫 요청부터만 다음 모델 호출에 포함한다. 화면에는 이전 대화도 남는다. */
  startsContext?: 'reset' | 'new'
  /** 확인 카드에서 이어 적은 앞선 요청들. 수정하거나 취소한 문장은 제외한다. */
  leadIn?: string[]
  date: string
  explicitSeason?: Season
  preferredColor?: string
  directItemIds?: string[]
  /** 다음 요청에도 유지할 명시 조건. 이번 한 벌만 교체하려고 임시 고정한 옷과 구분한다. */
  anchors: string[]
  season: Season
  scheme: ColorScheme
  filters: ConversationFilters
  pinned: string[]
  labels: string[]
  candidates: WardrobeItem[][]
}

/** 코디별 교체 조건은 대화가 열려 있는 동안만 보관하고 AI 응답 기록과 분리한다. */
export interface ConversationChoice extends TodayOutfitRecommendation {
  changes?: { previous: ConversationChoice; picked: string[]; removed: string[] }
}

/** 바로 바꾸기와 사진 미리보기 모두 검증된 한 자리와 설명만 갱신한다. */
export function replaceConversationItem(
  choice: ConversationChoice,
  targetItemId: string,
  item: WardrobeItem,
  replacement: OutfitReplacement,
  excludePrevious = false,
): ConversationChoice {
  const { headline, summary, reasons, colorSchemeApplied } = replacement
  const items = choice.items.map(previous => previous.id === targetItemId ? item : previous)
  const picked = (choice.changes?.picked ?? []).filter(id => id !== targetItemId)
  const removed = (choice.changes?.removed ?? []).filter(id => id !== item.id)
  if (excludePrevious) removed.unshift(targetItemId)
  return {
    ...choice, items, headline, summary, reasons, colorSchemeApplied,
    selectionCriteria: replacement.selectionCriteria,
    stylingPoint: undefined,
    changes: { previous: choice, picked: [...picked, item.id], removed },
  }
}

export function requestForChoice(request: OutfitRequest, choice: ConversationChoice): OutfitRequest {
  if (!choice.changes) return request
  const { picked, removed } = choice.changes
  const contains = (id: string) => choice.items.some(item => item.id === id)
  const { filters } = request
  return {
    ...request,
    anchors: [...new Set([...request.anchors.filter(contains), ...picked])],
    filters: {
      ...filters,
      requiredItemIds: filters.requiredItemIds.filter(contains),
      candidateItemIds: filters.candidateItemIds?.some(contains) ? filters.candidateItemIds : undefined,
      excludedItemIds: [...new Set([...filters.excludedItemIds, ...removed])].slice(0, 10),
    },
  }
}

export interface OutfitSelection {
  request: OutfitRequest
  choices: ConversationChoice[]
  index: number
}

type Plan =
  | { kind: 'request'; request: OutfitRequest }
  | { kind: 'choice'; index: number; note: string; pinned?: string[] }
  | { kind: 'previous' }
  | { kind: 'weather'; tomorrow: boolean }
  | { kind: 'notice'; note: string; suggestions?: WardrobeItem[] }

export function conversationMessages(history: OutfitSelection[], request: OutfitRequest) {
  const messages: string[] = []
  for (const entry of [...history.map(selection => selection.request), request]) {
    if (entry.startsContext) messages.length = 0
    if (entry.startsContext !== 'new') messages.push(...(entry.leadIn ?? []))
    messages.push(entry.message)
  }
  return messages.slice(-4)
}

// 모델이 새 요청으로 판단하면 다음 발화에 넘길 조건도 마지막 문장만으로 다시 구성한다.
export function newConversationRequest(request: OutfitRequest, items: WardrobeItem[]) {
  const plan = planConversation(request.message, items, request.date, null, undefined,
    request.filters.requiredItemIds[0], undefined, request.directItemIds)
  const clean = plan.kind === 'request' ? plan.request : {
    ...request, anchors: [], pinned: [], candidates: [], preferredColor: undefined, scheme: 'auto' as const,
    filters: { requiredItemIds: [], excludedItemIds: [], strictColorScheme: false },
  }
  return { ...clean, date: request.date, season: request.season, leadIn: request.leadIn, startsContext: 'new' as const }
}

const occasionNames = { date: '데이트룩', work: '출근룩', casual: '캐주얼', weekend: '주말' }

// 신발과 소품만 지정한 색인 코디는 제외한다. 계절이나 보류 설정이 달라지면 다시 찾는다.
function colorMatches(color: string, items: WardrobeItem[], date: string, excluded: string[]) {
  return matchRequest(color, items).filter(item => item.category !== 'shoes' && item.category !== 'accessory' &&
    !isWardrobeRecommendationPaused(item, date) && !excluded.includes(item.id))
}

function seasonItemIds(matches: WardrobeItem[], season: Season) {
  return [...new Set(matches.filter(item => item.seasons.includes(season)).map(item => item.id))].slice(0, 200)
}

/** 같은 코디 안에서 지정한 옷만 바뀐 경우에만 무료 교체로 표시한다. */
function alternativeIndex(selection: OutfitSelection, replace: WardrobeItem[], wanted: string[]) {
  const items = selection.choices[selection.index].items
  const fixed = items.filter(item => !replace.includes(item))
  return selection.choices.findIndex(({ items: next }, index) => {
    const ids = new Set(next.map(item => item.id))
    return index !== selection.index && next.length === items.length && fixed.every(item => ids.has(item.id)) &&
      replace.every(item => !ids.has(item.id)) && wanted.some(id => ids.has(id))
  })
}

/**
 * 무료로 답할 수 있는 요청을 먼저 처리하고 새 조합에 필요한 ID를 고른다.
 * 결과에서 직접 입력한 변경(change)은 독립적인 추천 문장이어도 직전 요청의 유효한 조건을 이어받는다.
 */
export function planConversation(
  message: string, items: WardrobeItem[], date: string, weather?: WeatherSnapshot | null,
  last?: OutfitSelection, preferredId?: string, draft?: OutfitRequest, directItemIds?: string[],
  mode?: 'change',
): Plan {
  const compact = message.replace(/\s+/g, '')
  const reset = /처음부터|새로시작|다시처음/.test(compact)
  const startsContext = reset || draft?.startsContext === 'reset' ? 'reset' : undefined
  if (startsContext) last = undefined
  // 이전 대화에는 공통 요청을 그대로 두고, 새 추천을 계획할 때만 보고 있는 조합의 변경을 합친다.
  if (last && mode === 'change') last = { ...last, request: requestForChoice(last.request, last.choices[last.index]) }
  const changing = mode === 'change' ? last?.request : undefined
  // 모델 판단 전에 후보를 좁힐 때는 독립적인 요청에 예전 옷이나 배색을 강제하지 않는다.
  const relative = Boolean(changing) || /^(좀)?더|좀더|다른겉옷|아까|그대로|유지|고정|바꿔|바꾸|교체|이코디|이조합|여기서|이대로|지금보다|말고|대신/.test(compact)
  const standalone = !relative && /룩|코디추천|추천해|코디해|골라줘|뭐입|새로운코디|면접|회사|직장|출근|소개팅|데이트|나들이/.test(compact)
  const extend = draft && !reset &&
    compact.replace(/[.!?]/g, '') !== draft.message.replace(/[\s.!?]/g, '')
  const leadIn = extend ? [...(draft.leadIn ?? []), draft.message].slice(-3) : []
  const day = conversationDay(message)
  const targetDate = day === 'tomorrow' ? getKoreaPlannerTomorrow(date)
    : day === 'today' || standalone ? date : (extend ? draft.date : undefined) ?? last?.request.date ?? date
  const available = items.filter(item => canSuggestWardrobeItem(item, targetDate))
  const latest = parseConversationIntent(message, available)
  const append = leadIn.length > 0 && (!latest.garments.length || Boolean(draft?.directItemIds?.length)) && !latest.excludedItemIds.length &&
    (latest.action === 'unknown' || latest.action === 'recommend')
  const intent = append && !standalone ? parseConversationIntent([...leadIn, message].join(' '), available) : latest
  // 목록에서 직접 선택한 상품은 이름에 포함된 계절·색 단어로 다시 찾아 바꾸지 않는다.
  const pickedIds = reset ? undefined : directItemIds ?? draft?.directItemIds
  if (pickedIds?.length) {
    const picked = pickedIds.flatMap(id => available.find(item => item.id === id) ?? [])
    if (picked.length !== pickedIds.length) return { kind: 'notice', note: '선택한 옷을 찾을 수 없어요. 옷장에서 다시 골라 주세요.' }
    const other = intent.garments.filter(g => !pickedIds.some(id => g.itemIds.includes(id)))
    if (picked.some(item => other.some(g => g.category === item.category) || intent.excludedItemIds.includes(item.id))) {
      return { kind: 'notice', note: '선택한 옷과 조건이 달라요. 대신 입고 싶은 옷을 알려 주세요.' }
    }
    const fixed = picked.map(item => ({ label: item.name, category: item.category, itemIds: [item.id], alternativeIds: [] }))
    intent.garments = [...fixed, ...other]
  }
  const { action, garments } = intent
  const notice = (note: string): Plan => ({ kind: 'notice', note })
  if (/^(안녕(하세요)?|하이|반가워|뭐해|ㅎ+)[?!.~]*$/.test(compact)) {
    return notice('오늘 어디 가세요? 약속이나 원하는 분위기를 말해 주면 옷장에서 같이 골라볼게요.')
  }
  // 이미 받은 조합을 설명할 때는 새 추천을 실행하지 않는다.
  const asksWhy = /왜|이유|어떤점이|근거/.test(compact)
  const wantsChange = /바꿔|바꾸|교체|다시추천|다른|더밝게|더어둡게|해줘|해주|말고/.test(compact)
  if (last && asksWhy && !wantsChange) {
    const choice = last.choices[last.index]
    if (choice.stylingPoint) return notice(choice.stylingPoint)
    return notice([...new Set([choice.summary, ...choice.reasons])].filter(Boolean).slice(0, 3).join('\n'))
  }
  // 명시적인 옷이나 색을 찾지 못해도 일정과 취향을 모델이 직접 해석할 수 있다.
  if (action === 'unknown' && !/[가-힣a-zA-Z0-9]/.test(compact)) return notice('어디에 입고 갈 옷을 찾고 있어요?')
  if (action === 'weather') return { kind: 'weather', tomorrow: targetDate === getKoreaPlannerTomorrow(date) }
  if (action === 'restore') {
    if (intent.restoreIndex == null) return { kind: 'previous' }
    const restored = last?.choices[intent.restoreIndex]
    if (restored && last?.request.pinned.some(id => !restored.items.some(item => item.id === id))) {
      return notice('고정한 옷이 없는 코디예요. 고정을 풀고 다시 선택해 주세요.')
    }
    return restored
      ? { kind: 'choice', index: intent.restoreIndex, note: '받아 둔 코디를 다시 열었어요.' }
      : notice('이 번호의 코디는 아직 없어요.')
  }
  const current = last?.choices[last.index].items ?? []
  const targets = current.filter(item => garments.some(g => g.category ? wardrobeItemHasCategory(item, g.category) : g.itemIds.includes(item.id)))
  const replace = action === 'replace' ? targets : []
  const byId = new Map(available.map(item => [item.id, item]))
  const inherit = action === 'keep' || action === 'replace' || (!standalone && (relative || intent.comfortPreferred !== undefined || Boolean(draft) || Boolean(last?.request.pinned.length)))
  const previous = inherit ? last?.request : undefined
  if (previous && current.some(item => !byId.has(item.id))) return notice('옷장이 바뀌었어요. 새 코디를 요청해 주세요.')
  const priorExclusions = changing?.filters.excludedItemIds.filter(id => byId.has(id)) ?? []
  const excludedItemIds = [...new Set([...priorExclusions, ...intent.excludedItemIds, ...replace.map(item => item.id)])]
  const pool = (ids: string[]) => ids.flatMap(id => {
    const item = byId.get(id)
    return item && !excludedItemIds.includes(id) ? [item] : []
  })
  const direct = changing?.directItemIds
  const candidates = garments.map(g => {
    const fixed = direct?.filter(id => g.itemIds.includes(id))
    return pool(fixed?.length ? fixed : g.itemIds)
  })
  const missing = candidates.findIndex(list => !list.length)
  if (missing >= 0) {
    const garment = garments[missing]
    return { kind: 'notice', note: '“' + garment.label + '”에 맞는 옷이 없어요. 다른 옷으로 찾아볼까요?',
      suggestions: pool(garment.alternativeIds).slice(0, 3) }
  }
  // ‘검정 말고’처럼 이전 색 후보를 전부 제외한 요청에는 그 색을 다시 요구하지 않는다.
  const clearColor = previous?.filters.preferredColorItemIds?.every(id => intent.excludedItemIds.includes(id))
  const preferredColor = intent.preferredColor ?? (clearColor ? undefined : previous?.preferredColor)
  const matches = preferredColor ? colorMatches(preferredColor, available, targetDate, excludedItemIds) : undefined
  if (matches && !matches.length) return notice('“' + preferredColor + '”에 맞는 옷이 없어요. 다른 색으로 찾아볼까요?')
  const changedStyle = intent.comfortPreferred !== undefined || intent.mood !== undefined || intent.preferredColor || intent.occasion || intent.brightness || intent.colorScheme || intent.season
  let pins = previous?.pinned ?? []
  if (action === 'keep' && last) {
    const fixed = targets.filter(item => garments.some(g => g.itemIds.includes(item.id)))
    if (!fixed.length) return notice('지금 코디에 고정할 옷이 없어요.')
    pins = [...new Set([...pins, ...fixed.map(item => item.id)])]
    if (!changedStyle) {
      return { kind: 'choice', index: last.index, pinned: pins,
        note: fixed.map(item => item.name).join(', ') + ' 고정 · 다음 추천에도 포함할게요.' }
    }
  }
  if (targets.some(item => (pins.includes(item.id) || direct?.includes(item.id)) &&
    (action === 'replace' || !garments.some(g => g.itemIds.includes(item.id))))) return notice('고정한 옷이에요. 고정을 풀고 다시 요청해 주세요.')
  if (last && targetDate === last.request.date && replace.length === 1 && garments.length === 1 && !changedStyle) {
    const index = alternativeIndex(last, replace, garments[0].itemIds)
    if (index >= 0 && last.choices[index].items.every(item => byId.has(item.id) && !excludedItemIds.includes(item.id))) return { kind: 'choice', index, note: '기존 추천에서 바꿨어요.' }
  }
  const scheme = intent.colorScheme ?? previous?.scheme ?? 'auto'
  const mood = intent.mood === null ? undefined : intent.mood ?? previous?.filters.mood
  const comfortPreferred = intent.comfortPreferred ?? previous?.filters.comfortPreferred
  const priorOccasion = previous?.filters.occasion
  const occasion = relative && intent.occasion === 'casual' && (priorOccasion === 'date' || priorOccasion === 'work' || (changing && priorOccasion === 'weekend'))
    ? priorOccasion : intent.occasion ?? priorOccasion
  const brightness = intent.brightness ?? previous?.filters.brightness
  const keepOutfit = last && /그대로입|이대로입|이코디로|이조합으로|그대로두/.test(compact)
    && !replace.length && !garments.length && !intent.excludedItemIds.length
  // 분위기만 바꾸면 ‘검정 코트’처럼 여러 벌을 비교한 조건을 유지한다. 직접 고른 상품만 한 벌로 고정한다.
  const priorCandidates = !garments.length && !keepOutfit ? changing?.filters.candidateItemIds : undefined
  if (priorCandidates) {
    const availableCandidates = pool(priorCandidates)
    if (!availableCandidates.length) return notice('이전 조건에 맞는 옷이 없어요. 다른 옷을 골라 주세요.')
    candidates.push(availableCandidates)
  }
  const chosen = !priorCandidates && current.find(item => previous?.filters.candidateItemIds?.includes(item.id))
  const anchors = [...new Set([...(previous?.anchors ?? []), ...(chosen ? [chosen.id] : [])])]
  const fixed = keepOutfit ? current.map(item => item.id) : replace.length ? current.filter(item => !replace.includes(item)).map(item => item.id)
    : anchors.filter(id => !targets.some(item => item.id === id))
  const explicitSeason = intent.season ?? changing?.explicitSeason
  const seasons = explicitSeason ? [explicitSeason] : [...new Set([
    previous?.season ?? (weather?.date === targetDate ? weather.recommendedSeason : getSeasonForDate(targetDate)),
    ...(matches?.flatMap(item => item.seasons) ?? []),
    ...candidates.flatMap(list => list.flatMap(item => item.seasons)),
  ])]
  const season = seasons.find(value => (!matches || matches.some(item => item.seasons.includes(value))) &&
    candidates.every(group => group.some(item => item.seasons.includes(value))) &&
    [...fixed, ...pins].every(id => byId.get(id)?.seasons.includes(value)))
  if (!season) return notice('같은 계절에 입을 수 있는 조합이 없어요. 다른 옷을 골라 주세요.')
  const options = candidates.map(group => group.filter(item => item.seasons.includes(season)))
  const compare = options.length === 1 && options[0].length > 1 && (action === 'recommend' || priorCandidates) &&
    !options[0].some(item => item.id === preferredId || pins.includes(item.id))
  const selected = compare ? [] : options.map(group => group.find(item => changing && pins.includes(item.id)) ??
    group.find(item => item.id === preferredId) ??
    (action === 'keep' ? group.find(item => current.some(prev => prev.id === item.id)) : undefined) ?? group[0])
  const requiredItemIds = [...new Set([...(direct ?? []), ...selected.map(item => item.id), ...pins, ...fixed])]
  if (requiredItemIds.length > 5 || excludedItemIds.length > 10 || requiredItemIds.some(id => excludedItemIds.includes(id))) {
    return notice('함께 적용하기 어려운 조건이에요. 꼭 입고 싶은 옷부터 알려주세요.')
  }
  const occasionLabel = occasion && occasionNames[occasion]
  const purpose = comfortPreferred ? (occasionLabel ? '편안한 ' + occasionLabel : '편안하게') : occasionLabel
  const labels = [...garments.slice(pickedIds?.length ?? 0).map(g => g.label), preferredColor, mood === 'street' ? '스트릿' : mood && '남성적', scheme !== 'auto' && getColorSchemeLabel(scheme),
    purpose, brightness && (brightness === 'lighter' ? '더 밝게' : '더 어둡게')].filter((s): s is string => Boolean(s))
  return { kind: 'request', request: {
    date: targetDate, message, startsContext, directItemIds: pickedIds ?? direct, ...(append && { leadIn }), season, explicitSeason, preferredColor, scheme, candidates: options, labels, pinned: pins,
    anchors: keepOutfit ? anchors : replace.length ? anchors.filter(id => !excludedItemIds.includes(id))
      : [...new Set([...selected.map(item => item.id), ...fixed])],
    filters: { requiredItemIds, excludedItemIds, strictColorScheme: scheme !== 'auto', occasion, brightness, mood,
      ...(comfortPreferred && { comfortPreferred }),
      ...(compare && { candidateItemIds: options[0].slice(0, 200).map(item => item.id) }),
      ...(matches && { preferredColorItemIds: seasonItemIds(matches, season) }) },
  } }
}

/** 예보가 뒤늦게 도착해도 사용자가 지정한 계절과 선택한 옷은 유지한다. */
export function applyForecastSeason(request: OutfitRequest, season: Season, items: WardrobeItem[]): OutfitRequest {
  if (request.explicitSeason || request.season === season || !request.filters.requiredItemIds.every(id =>
    items.some(item => item.id === id && item.seasons.includes(season)))) return request
  let filters = request.filters
  if (filters.candidateItemIds) {
    const candidateItemIds = seasonItemIds(request.candidates[0], season)
    if (!candidateItemIds.length) return request
    filters = { ...filters, candidateItemIds }
  }
  if (request.preferredColor) {
    const preferredColorItemIds = seasonItemIds(colorMatches(request.preferredColor, items, request.date, filters.excludedItemIds), season)
    if (!preferredColorItemIds.length) return request
    filters = { ...filters, preferredColorItemIds }
  }
  return { ...request, season, filters, candidates: request.candidates.map(group => group.filter(item => item.seasons.includes(season))) }
}
