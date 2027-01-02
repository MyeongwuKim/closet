/**
 * 용도:
 * 오늘·내일의 코디 추천 조회, 재추천, 플래너 저장을 관리한다.
 *
 * 동작 방식:
 * 계절·색감·날씨를 포함해 추천을 요청하고 사용자가 확정하면
 * 선택한 아이템과 추천 당시 기온을 플래너에 함께 저장한다.
 */
import { canReuseWardrobeRecommendation } from '@closet/types/wardrobe-preferences'
import { useRef, useState } from 'react'
import { useWardrobeItemsQuery } from '../../closet/api/wardrobeQueries'
import { getWardrobePreferenceKey } from '../../closet/utils/wardrobePreferences'
import type {
  OutfitPreview,
  Season,
  WardrobeItem,
  WeatherSnapshot,
} from '@closet/types'
import { getAccessToken } from '../../../lib/auth'
import { useUiStore } from '../../../stores/useUiStore'
import type { OutfitWardrobeItem } from '../../lookbook/types'
import { createOutfitItemInputs } from '../../lookbook/utils/createOutfitLayer'
import { usePlannerWeekQuery, useSetDirectPlannerEntryMutation } from '../api/plannerQueries'
import {
  type ConversationFilters,
  type RecommendationChatInput,
  readAllRecentTodayRecommendationHistory,
  useTodayOutfitRecommendationQuery,
} from '../api/todayOutfitQueries'
import { formatDateOnly, getCurrentWeekStart } from '../data/weeklyPlan'
import { usePlanStore } from '../stores/usePlanStore'
import type { ColorScheme } from '../data/colorSchemes'
import { useThermalRecommendationContextQuery } from '../api/thermalRecommendationQueries'
import { recommendationDayLabel, type RecommendationMode } from '../components/today-outfit-recommendation/recommendationFlow'
import type { ConversationChoice } from '../utils/conversationOutfit'
import { getThermalRecommendationMean } from '../utils/thermalRecommendationContext'
import { MAX_SEEN_RECOMMENDATIONS } from '../utils/todayRecommendationHistory'
import {
  formatRecommendationHeadline,
  getRecommendationCoreItemIds,
  getRecentRecommendationShoeIds,
  uniqueRecommendationOutfits,
  getRefreshExcludedOuterItemIds,
} from '../utils/todayOutfitRecommendation'

interface UseTodayOutfitRecommendationResultOptions {
  chat?: RecommendationChatInput
  filters?: ConversationFilters
  confirmInline?: (balance: number, signal: AbortSignal) => Promise<boolean>
  replay?: ConversationChoice[]
  initialChoice?: number
  onCancelCredit: () => void
  viewerId: string
  date: string
  season: Season
  colorScheme: ColorScheme
  includeAlternatives?: boolean
  baseItemId?: string
  hasScheduledOutfit: boolean
  mode: RecommendationMode
  weather?: WeatherSnapshot | null
}

export function useTodayOutfitRecommendationResult({
  filters, chat, confirmInline, replay, initialChoice,
  onCancelCredit,
  viewerId,
  date,
  season,
  colorScheme,
  includeAlternatives,
  baseItemId,
  hasScheduledOutfit,
  mode,
  weather,
}: UseTodayOutfitRecommendationResultOptions) {
  const pushToast = useUiStore((state) => state.pushToast)
  const hydrateEntries = usePlanStore((state) => state.hydrateEntries)
  // 추천을 새로 시작할 때 날짜별 기록을 고정한다. 연결 재시도와 무료 조회 갱신은 입력을 바꾸지 않는다.
  const [initialHistory] = useState(() => {
    const outfits = readAllRecentTodayRecommendationHistory(viewerId, date, MAX_SEEN_RECOMMENDATIONS)
      .map((entry) => entry.recommendation.items)
    return { seenOutfits: outfits.map(getRecommendationCoreItemIds), recentShoeItemIds: getRecentRecommendationShoeIds(outfits) }
  })
  const wardrobeQuery = useWardrobeItemsQuery(true, { refetchOnMount: 'always' })
  const preferenceKey = getWardrobePreferenceKey(wardrobeQuery.data ?? [])
  const wardrobeReady = wardrobeQuery.isSuccess && wardrobeQuery.isFetchedAfterMount && !wardrobeQuery.isFetching
  // 이 화면을 연 클릭이 허용한 최초 설정만 자동 실행한다. 이후 설정 변경은 재시도 버튼으로 승인한다.
  const [allowedPreferenceKey, setAllowedPreferenceKey] = useState<string | null>(null)
  if (wardrobeReady && allowedPreferenceKey === null) setAllowedPreferenceKey(preferenceKey)
  const preferencesChanged = allowedPreferenceKey !== null && allowedPreferenceKey !== preferenceKey
  // 최초 무료 확인 뒤의 같은 설정 재조회는 추천을 disable→enable 하지 않는다.
  // stale인 유료 쿼리가 재활성화되거나 상세 편집 상태가 사라지는 것을 막는다.
  const hasWardrobeContext = allowedPreferenceKey !== null
  const thermalQuery = useThermalRecommendationContextQuery(viewerId, date, weather)
  const requiresThermalContext = getThermalRecommendationMean(weather) !== null
  const isThermalContextReady = !requiresThermalContext ||
    (thermalQuery.isSuccess && thermalQuery.isFetchedAfterMount && !thermalQuery.isFetching)
  const thermalContext = requiresThermalContext ? thermalQuery.data : undefined
  const thermalRevision = thermalContext?.revision
  const previousDay = new Date(`${date}T00:00:00`)
  previousDay.setDate(previousDay.getDate() - 1)
  const previousDate = formatDateOnly(previousDay)
  const previousWeekQuery = usePlannerWeekQuery(getCurrentWeekStart(previousDay), Boolean(viewerId))
  const previousDayScope = JSON.stringify([viewerId, previousDate])
  const [previousDaySnapshot, setPreviousDaySnapshot] = useState<{ scope: string; outfits: string[][]; hasPlan: boolean } | null>(null)
  const previousDayContext = previousDaySnapshot?.scope === previousDayScope ? previousDaySnapshot : null
  const previousDayOutfits = previousDayContext?.outfits ?? null
  // 새로 연 추천에서 전날 플래너와 이 기기의 기록을 한 번 확인한다. 이후 일정 갱신이 유료 추천을 다시 시작하지 않는다.
  if (!previousDayOutfits && previousWeekQuery.isSuccess && !previousWeekQuery.isFetching && hasWardrobeContext) {
    const planned = previousWeekQuery.data.find((entry) => entry.date === previousDate)
    const recorded = readAllRecentTodayRecommendationHistory(viewerId, previousDate, MAX_SEEN_RECOMMENDATIONS - 1)
    const outfits = recorded.map((entry) => getRecommendationCoreItemIds(entry.recommendation.items))
    const hasPlan = Boolean(planned?.itemIds.length)
    if (planned && hasPlan) {
      const items = planned.outfitItems?.length ? planned.outfitItems : (wardrobeQuery.data ?? []).filter((item) => planned.itemIds.includes(item.id))
      outfits.unshift(getRecommendationCoreItemIds(items))
    }
    setPreviousDaySnapshot({ scope: previousDayScope, outfits: uniqueRecommendationOutfits(outfits), hasPlan })
  }
  const scope = JSON.stringify([date, season, colorScheme, baseItemId, weather, thermalRevision, preferenceKey])
  /** 재추천 조건은 체감 근거별로 구분하며 새 근거에는 이전 아우터 제외 조건을 이어 붙이지 않는다. */
  const [refresh, setRefresh] = useState<{
    scope: string; variation: number; excludedOuterItemIds: string[]; sourceItems: WardrobeItem[]; seenOutfits: string[][]; recentShoeItemIds: string[]
  } | null>(null)
  // 다른 추천을 취소하면 기존 조합과 사용자가 선택한 탭까지 복원한다.
  const previousSelection = useRef<{ refresh: typeof refresh; index: number } | null>(null)
  const variation = refresh?.scope === scope ? refresh.variation : 0
  const excludedOuterItemIds = refresh?.scope === scope ? refresh.excludedOuterItemIds : []
  const refreshSourceItems = refresh?.scope === scope ? refresh.sourceItems : []
  const history = refresh?.scope === scope ? refresh : initialHistory
  const { seenOutfits, recentShoeItemIds } = history
  const query = useTodayOutfitRecommendationQuery(
    viewerId,
    date,
    season,
    colorScheme,
    variation,
    excludedOuterItemIds,
    {
      filters, chat, confirmInline,
      onCancelCredit: () => {
        const previous = previousSelection.current
        if (!previous || refresh?.scope !== scope) return onCancelCredit()
        setRefresh(previous.refresh)
        selectChoice(previous.index)
        previousSelection.current = null
      },
      includeAlternatives,
      baseItemId,
      weather,
      thermalContext,
      enabled: !replay && isThermalContextReady && hasWardrobeContext && !preferencesChanged && previousDayOutfits !== null,
      previousDayOutfits: previousDayOutfits ?? undefined,
      seenOutfits: uniqueRecommendationOutfits(seenOutfits),
      recentShoeItemIds,
      wardrobe: wardrobeQuery.data,
      preferenceKey,
    },
  )
  const hasContextError = (requiresThermalContext && thermalQuery.isError) || wardrobeQuery.isError || preferencesChanged || (previousDayOutfits === null && previousWeekQuery.isError)
  const isWaitingForContext = (!hasWardrobeContext || (requiresThermalContext && !isThermalContextReady) || previousDayOutfits === null) && !hasContextError
  // 무료 근거 확인 중에는 이전 추천을 숨기고 기존 화면의 로딩·재시도 표시를 사용한다.
  const liveQuery = {
    ...query,
    wardrobeItems: wardrobeQuery.data ?? [],
    data: !hasContextError && !isWaitingForContext ? query.data : undefined,
    error: preferencesChanged ? new Error('옷장 설정이 바뀌었어요. 다시 추천받아주세요.') : wardrobeQuery.error ?? (previousDayOutfits === null ? previousWeekQuery.error : null) ?? (hasContextError ? thermalQuery.error : query.error),
    isError: hasContextError || (!isWaitingForContext && query.isError),
    isPending: hasContextError ? false : isWaitingForContext || query.isPending,
    isLoading: !hasContextError && (isWaitingForContext || query.isLoading),
    isFetching: wardrobeQuery.isFetching || (previousDayOutfits === null && previousWeekQuery.isFetching) || (requiresThermalContext && thermalQuery.isFetching) || query.isFetching,
    isSuccess: !hasContextError && !isWaitingForContext && query.isSuccess,
    status: hasContextError ? 'error' as const : isWaitingForContext ? 'pending' as const : query.status,
    /** 재시도에서는 체감 근거부터 다시 읽고, 같은 버전일 때만 현재 추천을 재요청한다. 새 버전은 새 키가 자동 조회한다. */
    refetch: async () => {
      const wardrobe = await wardrobeQuery.refetch()
      if (!wardrobe.data || wardrobe.error) return wardrobe
      if (!previousDayOutfits) return previousWeekQuery.refetch()
      const freshPreferenceKey = getWardrobePreferenceKey(wardrobe.data)
      if (freshPreferenceKey !== allowedPreferenceKey) {
        setAllowedPreferenceKey(freshPreferenceKey)
        return wardrobe
      }
      if (requiresThermalContext) {
        const result = await thermalQuery.refetch()
        if (!result.data || result.error || result.data.revision !== thermalRevision) return result
      }
      return query.refetch()
    },
  }
  // 기존 후보 복원은 같은 키의 새 추천 실패·재시도와 분리하고 현재 옷장에서 유효한 조합만 보여준다.
  const reusable = replay && wardrobeReady && replay.every(result =>
    result.date === date && canReuseWardrobeRecommendation(result.items, wardrobeQuery.data, date, []))
  const recommendationQuery = replay ? {
    ...liveQuery,
    data: reusable ? replay[0] : undefined,
    error: wardrobeQuery.error ?? (reusable ? null : new Error('옷장에 없는 옷이나 추천을 보류한 옷이 있어요.')),
    isLoading: !wardrobeReady && !wardrobeQuery.isError,
    isError: !reusable,
    isFetching: wardrobeQuery.isFetching,
    refetch: () => wardrobeQuery.refetch(),
  } : liveQuery
  const setDirectPlannerEntry = useSetDirectPlannerEntryMutation()
  // 선택 변경은 이미 받은 조합 사이에서만 이뤄지며 재추천 시 첫 조합으로 돌아간다.
  const [choiceIndex, selectChoice] = useState(initialChoice ?? 0)
  const primary = recommendationQuery.data
  // 교체와 되돌리기는 이 대화의 각 코디에만 적용한다. 최초 AI 응답과 추천 기록은 그대로 보존한다.
  const [edits, setEdits] = useState<Record<number, ConversationChoice>>({})
  const originals = primary ? replay ?? [primary, ...(primary.alternatives ?? [])] : []
  const choices: ConversationChoice[] = originals.map((original, index) => edits[index] ?? original)
  function editChoice(index: number, next: ConversationChoice) {
    selectChoice(index)
    setEdits(current => ({ ...current, [index]: next }))
  }
  const queriedRecommendation = choices[choiceIndex] ?? primary
  const isBaseItemMissing = Boolean(
    !replay && baseItemId &&
      queriedRecommendation?.ready &&
      !originals[choiceIndex]?.items.some((item) => item.id === baseItemId),
  )
  const recommendation = isBaseItemMissing || !queriedRecommendation
    ? undefined
    : mode !== 'today' && formatRecommendationHeadline(queriedRecommendation.headline) === '오늘은 이 조합으로 입어보세요'
      ? { ...queriedRecommendation, headline: '이 조합으로 입어보세요' }
      : queriedRecommendation
  const errorMessage =
    recommendationQuery.error instanceof Error
      ? recommendationQuery.error.message
      : isBaseItemMissing
        ? '선택한 옷이 추천에 포함되지 않았어요. 다시 추천받아 주세요.'
        : '잠시 후 다시 시도해주세요. 문제가 계속되면 연결 상태를 확인해주세요.'

  // 이전 아우터를 제외한 결과가 하나여도 제외 조건을 바꾸면 다른 옷을 고를 수 있다.
  // 제외 조건이 없는 전체 후보가 하나일 때만 재추천을 막는다.
  const hasOtherCombination = (recommendation?.combinationCount ?? Infinity) > choices.length || excludedOuterItemIds.length > 0

  /** 본 코디를 누적 제외하며 현재 신발을 가장 최근 이력으로 옮긴다. 기준 아이템은 유지한다. */
  const requestAnotherRecommendation = () => {
    if (recommendationQuery.isFetching || !hasOtherCombination) return

    const currentItems = recommendation?.items ?? []
    const shown = [currentItems, ...choices.map(choice => choice.items)]
    previousSelection.current = { refresh, index: choiceIndex }
    selectChoice(0)
    setRefresh({
      scope, variation: weather ? 0 : (variation + 1) % 21,
      excludedOuterItemIds: weather ? [] : getRefreshExcludedOuterItemIds(currentItems, baseItemId),
      seenOutfits: uniqueRecommendationOutfits([...shown.map(getRecommendationCoreItemIds), ...seenOutfits]).slice(0, MAX_SEEN_RECOMMENDATIONS),
      recentShoeItemIds: [...new Set([...getRecentRecommendationShoeIds(shown), ...recentShoeItemIds])].slice(0, MAX_SEEN_RECOMMENDATIONS),
      sourceItems: currentItems,
    })
  }

  /** 화면을 열 때 선택한 날짜에 추천을 저장하고, 성공한 경우에만 플래너에 적용 완료를 알린다. */
  const applyRecommendation = async (
    selectedItems: OutfitWardrobeItem[] = recommendation?.items ?? [],
    previewImage?: OutfitPreview,
  ) => {
    if (!recommendation?.ready) return false

    const token = getAccessToken()
    if (token !== getAccessToken()) return false

    try {
      const nextEntries = await setDirectPlannerEntry.mutateAsync({
        weekStartsOn: getCurrentWeekStart(new Date(`${date}T00:00:00`)),
        date,
        itemIds: selectedItems.map((item) => item.id),
        items: createOutfitItemInputs(selectedItems),
        previewImage,
        recommendationName: formatRecommendationHeadline(
          recommendation.headline,
        ),
        recommendationStyle: '옷장 추천',
        weatherSummary: recommendation.weather?.summary,
        temperatureC: recommendation.weather?.temperatureC,
      })
      if (token !== getAccessToken()) return false
      const savedEntry = nextEntries.find((entry) => entry.date === date)
      if (!savedEntry?.outfitId) throw new Error('저장한 날짜의 코디를 찾지 못했어요.')
      hydrateEntries(nextEntries)
      const dayLabel = recommendationDayLabel(mode, date)
      return {
        previewImageAssetId: savedEntry.previewImageAssetId,
        successMessage: hasScheduledOutfit
          ? `${dayLabel}의 코디를 추천 조합으로 바꿨어요.`
          : `추천 코디를 ${dayLabel} 일정에 담았어요.`,
      }
    } catch (error) {
      if (token !== getAccessToken()) return false
      pushToast(
        error instanceof Error ? error.message : '추천 코디를 담지 못했어요.',
        'error',
      )
      return false
    }
  }

  return {
    recommendation,
    choices,
    replacementContext: {
      viewerId, date, season, colorScheme, weather: weather ?? undefined, thermalContextRevision: thermalRevision,
      previousDayOutfitItemIds: previousDayOutfits ?? [], seenOutfitItemIds: uniqueRecommendationOutfits(seenOutfits), recentShoeItemIds,
      ready: previousDayOutfits !== null && isThermalContextReady && !preferencesChanged,
    },
    previousDate,
    hasPreviousDayPlan: previousDayContext?.hasPlan ?? false,
    recommendationQuery,
    refreshSourceItems,
    hasOtherCombination,
    errorMessage,
    isSaving: setDirectPlannerEntry.isPending,
    actions: {
      selectChoice,
      editChoice,
      requestAnotherRecommendation,
      applyRecommendation,
    },
  }
}
