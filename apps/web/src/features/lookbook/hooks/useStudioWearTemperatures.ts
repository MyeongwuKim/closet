import { useQuery } from '@tanstack/react-query'
import { graphqlRequest } from '../../../lib/graphql'
import { useMeQuery } from '../../settings/api/profileQueries'
import { indexWearTemperatures, type StudioWearGroup } from '../utils/studioWardrobeFilters'

interface StudioWearPage {
  items: StudioWearGroup[]
  nextCursor: string | null
  hasNextPage: boolean
}

/** 기온 필터를 고른 경우에만 옷 ID와 날짜별 기온을 끝까지 조회한다. 첫 페이지만으로 미기록 여부를 판단하지 않는다. */
export function useStudioWearTemperatures(enabled: boolean) {
  const viewer = useMeQuery()
  return useQuery({
    queryKey: ['planner', 'studio-wear-temperatures', viewer.data?.id],
    enabled: enabled && Boolean(viewer.data?.id),
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      let cursor: string | null = null
      const groups: StudioWearGroup[] = []
      do {
        const data: { temperatureWearHistory: StudioWearPage } = await graphqlRequest(`
          query TemperatureWearHistoryStudio($input: TemperatureWearHistoryInput) {
            temperatureWearHistory(input: $input) {
              nextCursor hasNextPage
              items { records { temperatureC } outfit { items { wardrobeItemId } } }
            }
          }
        `, { input: { cursor, limit: 50 } }, signal)
        const page = data.temperatureWearHistory
        groups.push(...page.items)
        cursor = page.hasNextPage ? page.nextCursor : null
      } while (cursor)
      return indexWearTemperatures(groups)
    },
  })
}
