/**
 * 용도:
 * 선택한 날짜의 코디 추천을 조회하고 날짜·기준 아이템·색감·날씨별 캐시와 추천 기록을 관리한다.
 *
 * 동작 방식:
 * 계절·색감과 선택한 날씨를 GraphQL에 전달하고
 * 요청한 날짜와 기준 아이템이 맞는 유효한 결과만 로컬 추천 기록에 저장한다.
 * 새 추천은 조회 전에 잔액과 광고 지급을 확인한다. 실행 중 다른 요청이 횟수를 쓰면 같은 조건으로 한 번 재확인한다.
 */
import { useId, useState } from 'react'
import { outfitRecommendationRevisionKey } from '../../lookbook/api/outfitRecommendationCache'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { canReuseWardrobeRecommendation } from '@closet/types/wardrobe-preferences'
import type {
  Season,
  ThermalRecommendationContext,
  TodayOutfitRecommendation,
  WeatherSnapshot,
  WardrobeItem,
} from '@closet/types'
import { GraphqlRequestError, graphqlRequest } from '../../../lib/graphql'
import { previewCreditKeys } from '../../lookbook/api/previewCreditQueries'
import { confirmAiCredit, requireAiCredit } from '../../lookbook/api/requireAiCredit'
import { queryKeys } from '../../../lib/queryKeys'
import type { ColorScheme } from '../data/colorSchemes'
import { normalizeRecommendationText } from '../utils/recommendationText'
import { getThermalRecommendationMean, matchesThermalRecommendationContext } from '../utils/thermalRecommendationContext'
import { assertCurrentThermalRecommendationContext, refreshChangedThermalRecommendationContext } from './thermalRecommendationQueries'
import {
  toWardrobeItem,
  wardrobeItemFields,
  type WardrobeItemPayload,
} from '../../closet/api/wardrobeQueries'
import {
  matchesTodayRecommendationBaseItem,
  storeTodayRecommendation,
} from '../utils/todayRecommendationHistory'

export {
  getTodayRecommendationItemKey,
  readAllRecentTodayRecommendationHistory,
  readRecentTodayRecommendationHistory,
  readTodayRecommendationHistory,
  type TodayRecommendationHistoryEntry,
} from '../utils/todayRecommendationHistory'

const recommendationFields = `
  date season ready combinationCount previousDayRepeatOnly seenOutfitsOnly headline summary style reasons colorSchemeApplied stylingPoint
  selectionCriteria { label value itemIds }
  profileSummary model source
  thermalContext { revision direction strength sampleCount }
  weather {
    date temperatureC meanTemperatureC minTemperatureC maxTemperatureC
    apparentTemperatureC precipitationProbability weatherCode
    summary recommendedSeason source attribution attributionUrl
  }
  items { ${wardrobeItemFields} }
`

interface TodayOutfitRecommendationPayload
  extends Omit<TodayOutfitRecommendation, 'items' | 'alternatives'> {
  alternatives?: TodayOutfitRecommendationPayload[] | null
  items: WardrobeItemPayload[]
}

/** 사용권 승인 뒤에만 서버로 전달한다. 이전 메시지부터 현재 요청까지 최대 네 문장이다. */
export interface RecommendationChatInput {
  conversation: string[]
  previousItemIds?: string[]
  continueConversation?: boolean
}

/** 옷과 배색·순위 조건은 문장과 별도로 서버에서 검증한다. */
export interface ConversationFilters {
  requiredItemIds: string[]
  excludedItemIds: string[]
  occasion?: 'casual' | 'work' | 'weekend' | 'date'
  /** 같은 조건의 여러 옷 중 하나를 조합에 반드시 포함한다. */
  candidateItemIds?: string[]
  brightness?: 'lighter' | 'darker'
  mood?: 'masculine' | 'street'
  comfortPreferred?: boolean
  /** 색상만 지정했을 때 추천마다 적어도 한 벌 포함해야 하는 의류 후보. */
  preferredColorItemIds?: string[]
  strictColorScheme: boolean
}

interface TodayOutfitRecommendationQueryOptions {
  chat?: RecommendationChatInput
  filters?: ConversationFilters
  confirmInline?: (balance: number, signal: AbortSignal) => Promise<boolean>
  onCancelCredit: () => void
  includeAlternatives?: boolean
  wardrobe?: WardrobeItem[]
  preferenceKey?: string
  previousDayOutfits?: string[][]
  seenOutfits?: string[][]
  recentShoeItemIds?: string[]
  enabled?: boolean
  baseItemId?: string
  weather?: WeatherSnapshot | null
  /** 날씨의 일평균이 있을 때 먼저 새로 조회한 체감 근거. 조회 준비는 결과 Hook에서 담당한다. */
  thermalContext?: ThermalRecommendationContext | null
}

function getWeatherKey(weather?: WeatherSnapshot | null) {
  return weather
    ? JSON.stringify(weather)
    : undefined
}

/** 지난 조회나 잘못 연결된 예보가 다른 날짜의 추천으로 표시되는 것을 막는다. */
function matchesRecommendationDate(recommendation: TodayOutfitRecommendation, date: string) {
  return recommendation.date === date && (!recommendation.weather || recommendation.weather.date === date)
}

function validateRecommendationDate(recommendation: TodayOutfitRecommendation, date: string) {
  if (!matchesRecommendationDate(recommendation, date)) {
    throw new Error('추천 날짜가 플래너에서 선택한 날짜와 달라요. 다시 시도해주세요.')
  }
}

function validateRecommendationBaseItem(
  recommendation: TodayOutfitRecommendation,
  baseItemId?: string,
) {
  if (
    recommendation.ready &&
    !matchesTodayRecommendationBaseItem(recommendation, baseItemId)
  ) {
    throw new Error(
      '선택한 아이템이 추천에 포함되지 않았어요. 다시 추천받아 주세요.',
    )
  }
  return normalizeRecommendationText(recommendation)
}

export function useTodayOutfitRecommendationQuery(
  viewerId: string,
  date: string,
  season: Season,
  colorScheme: ColorScheme,
  variation: number,
  excludedOuterItemIds: string[],
  {
    onCancelCredit,
    filters,
    chat,
    confirmInline,
    includeAlternatives = false,
    wardrobe,
    preferenceKey,
    previousDayOutfits,
    seenOutfits,
    recentShoeItemIds,
    enabled = true,
    baseItemId,
    weather,
    thermalContext,
  }: TodayOutfitRecommendationQueryOptions,
) {
  const client = useQueryClient()
  // 각 대화 턴은 별도 컴포넌트로 마운트한다. 원문 없이 같은 조건의 다른 요청을 구분한다.
  const chatId = useId()
  // 열린 화면에서 옷을 편집해도 추천을 자동 실행하지 않는다. 다음 진입부터 새 옷장으로 구분한다.
  const [wardrobeRevision] = useState(() => client.getQueryData<number>(outfitRecommendationRevisionKey) ?? 0)
  const meanTemperatureC = getThermalRecommendationMean(weather)
  const thermalContextRevision = meanTemperatureC !== null ? thermalContext?.revision : undefined
  const weatherKey = getWeatherKey(weather)
  const matchesPreferences = (result: TodayOutfitRecommendation) => !wardrobe || canReuseWardrobeRecommendation(result.items, wardrobe, date, baseItemId ? [baseItemId] : [])
  return useQuery<TodayOutfitRecommendation>({
    queryKey: [...queryKeys.planner.todayRecommendation(
      viewerId,
      date,
      season,
      colorScheme,
      variation,
      excludedOuterItemIds,
      baseItemId,
      weatherKey,
      thermalContextRevision,
      preferenceKey,
      previousDayOutfits,
      seenOutfits,
      recentShoeItemIds,
    ), wardrobeRevision, ...(chat ? [chatId] : []), ...(filters ? [filters] : []), ...(includeAlternatives ? ['alternatives'] : [])],
    ...(chat && { gcTime: 0 }),
    enabled: enabled && Boolean(viewerId) && Boolean(date) && (meanTemperatureC === null || Boolean(thermalContextRevision)),
    meta: { includeAlternatives, baseItemId, colorScheme, weatherKey, thermalContextRevision, preferenceKey },
    placeholderData: (previousData, previousQuery) =>
      !filters &&
      previousQuery?.meta?.includeAlternatives === includeAlternatives &&
      previousQuery?.meta?.baseItemId === baseItemId &&
      previousQuery?.meta?.colorScheme === colorScheme &&
      previousQuery?.meta?.weatherKey === weatherKey &&
      previousQuery?.meta?.thermalContextRevision === thermalContextRevision &&
      previousQuery?.meta?.preferenceKey === preferenceKey &&
      previousData !== undefined &&
      matchesRecommendationDate(previousData, date) &&
      matchesThermalRecommendationContext(previousData, thermalContextRevision) &&
      matchesPreferences(previousData) &&
      (!previousData?.ready ||
        matchesTodayRecommendationBaseItem(previousData, baseItemId))
        ? previousData
        : undefined,
    select: (recommendation) => {
      validateRecommendationDate(recommendation, date)
      if (!matchesPreferences(recommendation)) throw new Error('추천 보류 설정이 바뀌었어요. 다시 추천받아주세요.')
      if (!matchesThermalRecommendationContext(recommendation, thermalContextRevision)) throw new Error('착용 체감이 바뀌어 추천을 다시 확인해야 해요.')
      return validateRecommendationBaseItem(recommendation, baseItemId)
    },
    staleTime: 5 * 60_000,
    refetchOnReconnect: false,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal, queryKey }): Promise<TodayOutfitRecommendation> => {
      if (meanTemperatureC !== null) {
        if (!thermalContextRevision) throw new Error('착용 체감 정보를 먼저 확인해주세요.')
        await assertCurrentThermalRecommendationContext(client, viewerId, date, meanTemperatureC, thermalContextRevision, signal)
      }
      // 저장한 결과를 다시 읽을 때는 광고를 요구하지 않는다. 새 조건의 추천은 실행 전에 잔액을 확인한다.
      const cached = client.getQueryData<TodayOutfitRecommendation>(queryKey)
      const hasCurrentCache = cached && matchesRecommendationDate(cached, date) && matchesThermalRecommendationContext(cached, thermalContextRevision) && matchesTodayRecommendationBaseItem(cached, baseItemId)
      if (hasCurrentCache && cached.ready && [cached, ...(cached.alternatives ?? [])].every(matchesPreferences)) return cached
      if (!await requireAiCredit(client, viewerId, 'recommendation', signal)) throw new Error('잔액을 확인한 뒤 추천받기 버튼을 다시 눌러주세요.')
      if (!await confirmAiCredit(client, viewerId, 'recommendation', signal, confirmInline)) {
        onCancelCredit()
        throw new Error('코디 추천을 취소했어요.')
      }
      const request = async (retryConnection = true): Promise<{ todayOutfitRecommendation: TodayOutfitRecommendationPayload }> => {
        try {
          return await graphqlRequest<
            { todayOutfitRecommendation: TodayOutfitRecommendationPayload },
            {
              input: Partial<ConversationFilters & RecommendationChatInput> & {
                date: string
                season: Season
                colorScheme: ColorScheme
                variation: number
                excludedOuterItemIds: string[]
                previousDayOutfitItemIds?: string[][]
                seenOutfitItemIds?: string[][]
                recentShoeItemIds?: string[]
                includeAlternatives?: boolean
                baseItemId?: string
                weather?: WeatherSnapshot
                thermalContextRevision?: string
              }
            }
          >(
            `
              query TodayOutfitRecommendation(
                $input: TodayOutfitRecommendationInput!
              ) {
                todayOutfitRecommendation(input: $input) {
                  ${recommendationFields}
                  ${chat ? 'conversationScope' : ''}
                  ${includeAlternatives ? `alternatives { ${recommendationFields} }` : ''}
                }
              }
            `,
            {
              input: {
                ...filters,
                ...chat,
                date,
                season,
                colorScheme,
                variation,
                excludedOuterItemIds,
                ...(previousDayOutfits?.length ? { previousDayOutfitItemIds: previousDayOutfits } : {}),
                ...(seenOutfits?.length ? { seenOutfitItemIds: seenOutfits } : {}),
                ...(recentShoeItemIds?.length ? { recentShoeItemIds } : {}),
                ...(includeAlternatives ? { includeAlternatives } : {}),
                ...(baseItemId !== undefined ? { baseItemId } : {}),
                ...(weather ? { weather } : {}),
                ...(thermalContextRevision ? { thermalContextRevision } : {}),
              },
            },
            signal,
          )
        } catch (error) {
          // 응답 연결이 끊겨도 같은 입력으로 한 번 더 조회하면 서버가 완료한 결과를 재사용한다.
          if (retryConnection && !signal.aborted && !(error instanceof GraphqlRequestError)) {
            return request(false)
          }
          if (error instanceof GraphqlRequestError && error.code === 'THERMAL_CONTEXT_CHANGED' && meanTemperatureC !== null && thermalContextRevision) {
            await refreshChangedThermalRecommendationContext(client, viewerId, date, meanTemperatureC, thermalContextRevision, signal)
          }
          throw error
        }
      }
      let data: { todayOutfitRecommendation: TodayOutfitRecommendationPayload }
      try {
        data = await request()
      } catch (error) {
        if (!(error instanceof GraphqlRequestError) || error.code !== 'RECOMMENDATION_CREDITS_EXHAUSTED' || signal.aborted) throw error
        void client.invalidateQueries({ queryKey: previewCreditKeys.all })
        if (!await requireAiCredit(client, viewerId, 'recommendation', signal)) throw new Error('잔액을 확인한 뒤 추천받기 버튼을 다시 눌러주세요.', { cause: error })
        data = await request()
      } finally {
        void client.invalidateQueries({ queryKey: previewCreditKeys.balance(viewerId, 'recommendation') })
      }

      // 모든 후보를 먼저 검증한 후 각각 독립된 기록으로 남긴다.
      const primary = data.todayOutfitRecommendation
      const payloads = [primary, ...(includeAlternatives ? primary.alternatives ?? [] : [])]
      const choices = payloads.map(payload => {
        const choice = validateRecommendationBaseItem({
          ...payload, alternatives: undefined, items: payload.items.map(toWardrobeItem),
        }, baseItemId)
        validateRecommendationDate(choice, date)
        if (filters && choice.ready) {
          const ids = new Set(choice.items.map(item => item.id))
          if (filters.requiredItemIds.some(id => !ids.has(id)) || filters.excludedItemIds.some(id => ids.has(id)) ||
            (filters.candidateItemIds && !filters.candidateItemIds.some(id => ids.has(id))) ||
            (filters.preferredColorItemIds && !filters.preferredColorItemIds.some(id => ids.has(id))) ||
            (filters.strictColorScheme && !choice.colorSchemeApplied)) {
            throw new Error('요청한 조건과 다른 코디가 도착했어요. 조건을 다시 확인해 주세요.')
          }
        }
        if (!matchesPreferences(choice)) throw new Error('추천 보류 설정이 바뀌었어요. 다시 추천받아주세요.')
        if (!matchesThermalRecommendationContext(choice, thermalContextRevision)) throw new Error('추천에 반영된 착용 체감을 확인하지 못했어요. 다시 시도해주세요.')
        return choice
      })
      for (const choice of [...choices].reverse()) {
        if (choice.ready && choice.items.length > 0) {
          storeTodayRecommendation(viewerId, date, season, null, variation, choice, baseItemId, colorScheme)
        }
      }
      const [recommendation, ...alternatives] = choices
      if (includeAlternatives) return { ...recommendation, alternatives }
      return recommendation
    },
  })
}
