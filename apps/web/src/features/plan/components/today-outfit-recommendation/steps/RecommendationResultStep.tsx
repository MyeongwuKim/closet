import type { Season, WeatherSnapshot } from '@closet/types'
import { TodayOutfitRecommendationResult } from '../TodayOutfitRecommendationResult'
import type { RecommendationMode } from '../recommendationFlow'

interface RecommendationResultStepProps {
  viewerId: string
  date: string
  season: Season
  hasScheduledOutfit: boolean
  mode: RecommendationMode
  includeAlternatives?: boolean
  baseItemId?: string
  weather?: WeatherSnapshot | null
  onOpenCloset: () => void
  onOpenLookbook?: () => void
  onApplied?: () => void
}

export function RecommendationResultStep({
  viewerId,
  date,
  season,
  hasScheduledOutfit,
  mode,
  includeAlternatives,
  baseItemId,
  weather,
  onOpenCloset,
  onOpenLookbook,
  onApplied,
}: RecommendationResultStepProps) {
  return (
    <section className="h-full min-h-0 [@media(max-height:620px)]:h-auto">
      <TodayOutfitRecommendationResult
        key={`${viewerId}:${date}:${season}:${baseItemId ?? 'all'}`}
        viewerId={viewerId}
        date={date}
        season={season}
        colorScheme="auto"
        hasScheduledOutfit={hasScheduledOutfit}
        mode={mode}
        includeAlternatives={includeAlternatives}
        baseItemId={baseItemId}
        weather={weather}
        onOpenCloset={onOpenCloset}
        onOpenLookbook={onOpenLookbook}
        onApplied={onApplied}
      />
    </section>
  )
}
