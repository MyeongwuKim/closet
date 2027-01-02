import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import type { OutfitChangeSuggestion, OutfitReplacement, Season, WeatherSnapshot } from '@closet/types'
import { graphqlRequest } from '../../../lib/graphql'
import type { ConversationFilters } from './todayOutfitQueries'
import type { ColorScheme } from '../data/colorSchemes'

export interface ReplacementContext {
  viewerId: string
  ready: boolean
  date: string
  season: Season
  colorScheme: ColorScheme
  weather?: WeatherSnapshot
  thermalContextRevision?: string
  previousDayOutfitItemIds: string[][]
  seenOutfitItemIds: string[][]
  recentShoeItemIds: string[]
}

const replacementFields = 'itemId headline summary reasons brightness warmer colorSchemeApplied selectionCriteria { label value itemIds }'

/** 선택한 조합의 한 벌 변경을 한 번에 조회한다. 같은 대화에서 탭 전환과 되돌리기는 받은 선택지를 재사용한다. */
export function useOutfitChangeSuggestions(
  { viewerId, ready, ...conditions }: ReplacementContext,
  filters: ConversationFilters,
  itemIds: string[],
  lockedIds: string[],
) {
  const session = useId()
  const requiredItemIds = [...new Set([...filters.requiredItemIds, ...lockedIds])]
  const variables = {
    input: { ...conditions, ...filters, requiredItemIds, baseItemId: filters.requiredItemIds[0] },
    itemIds,
  }
  return useQuery({
    queryKey: ['outfitChangeSuggestions', viewerId, session, variables],
    enabled: ready && itemIds.some(id => !requiredItemIds.includes(id)),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      await Promise.resolve()
      signal.throwIfAborted()
      const result = await graphqlRequest<{ outfitChangeSuggestions: OutfitChangeSuggestion[] }>(
        `query OutfitChangeSuggestions($input: TodayOutfitRecommendationInput!, $itemIds: [ID!]!) {
          outfitChangeSuggestions(input: $input, itemIds: $itemIds) {
            label targetItemId replacement { ${replacementFields} }
          }
        }`,
        variables, signal,
      )
      return result.outfitChangeSuggestions
    },
  })
}

/** 교체창을 연 동안만 조회한다. 대화 원문과 유료 추천 실행 경로를 사용하지 않는다. */
export function useOutfitReplacements(
  { viewerId, ready, ...conditions }: ReplacementContext,
  filters: ConversationFilters,
  itemIds: string[],
  targetItemId: string,
) {
  const variables = { input: { ...conditions, ...filters, baseItemId: filters.requiredItemIds[0] }, itemIds, targetItemId }
  return useQuery({
    queryKey: ['outfitReplacements', viewerId, variables],
    enabled: ready,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      // 같은 렌더에서 교체창 구독이 취소되면 네이티브 브리지나 네트워크까지 보내지 않는다.
      await Promise.resolve()
      signal.throwIfAborted()
      const result = await graphqlRequest<{ outfitReplacements: OutfitReplacement[] }>(
        `query OutfitReplacements($input: TodayOutfitRecommendationInput!, $itemIds: [ID!]!, $targetItemId: ID!) {
          outfitReplacements(input: $input, itemIds: $itemIds, targetItemId: $targetItemId) {
            ${replacementFields}
          }
        }`,
        variables, signal,
      )
      return result.outfitReplacements
    },
  })
}
