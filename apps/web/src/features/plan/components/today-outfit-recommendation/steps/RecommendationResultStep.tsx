import type { Season, WeatherSnapshot } from '@closet/types'
import { ChevronLeft } from 'lucide-react'
import { RecommendationQuickReply } from '../RecommendationChatUi'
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
  onBack?: () => void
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
  onBack,
  onOpenCloset,
  onOpenLookbook,
  onApplied,
}: RecommendationResultStepProps) {
  return (
    <section className="flex h-full min-h-0 flex-col gap-2 py-1 [@media(max-height:620px)]:h-auto">
      <div className="min-h-0 flex-1">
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
      </div>
      {onBack && (
        <div className="flex shrink-0 justify-end">
          <RecommendationQuickReply secondary delayMs={440} onClick={onBack}>
            <span className="inline-flex items-center gap-1">
              <ChevronLeft size={13} /> 뒤로가기
            </span>
          </RecommendationQuickReply>
        </div>
      )}
    </section>
  )
}
