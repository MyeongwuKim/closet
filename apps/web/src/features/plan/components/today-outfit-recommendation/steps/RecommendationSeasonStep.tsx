import { ChevronLeft } from 'lucide-react'
import type { Season } from '@closet/types'
import { seasonOptions } from '../../../../../constants/seasons'
import {
  RecommendationAssistantMessage,
  RecommendationQuickReply,
} from '../RecommendationChatUi'
import type { RecommendationMode, SeasonChoice } from '../recommendationFlow'

interface RecommendationSeasonStepProps {
  mode: RecommendationMode
  registeredSeasons?: readonly Season[]
  onBack: () => void
  onSelect: (choice: SeasonChoice) => void
}

/** 날짜 추천의 예보·계절 또는 기준 옷에 등록된 계절을 고른다. */
export function RecommendationSeasonStep({
  mode,
  registeredSeasons,
  onBack,
  onSelect,
}: RecommendationSeasonStepProps) {
  const weatherLabel = mode === 'tomorrow' ? '내일 예보' : '현재 날씨'
  const options = registeredSeasons ? seasonOptions.filter(({ value }) => registeredSeasons.includes(value)) : seasonOptions

  return (
    <section
      className="flex h-full flex-col gap-2 py-1"
      aria-live="polite"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col justify-center gap-3 py-1">
          <RecommendationAssistantMessage>
            <p className="font-black">어떤 계절의 코디를 찾을까요?</p>
            <p className="mt-0.5 text-muted">
              {registeredSeasons ? '선택한 옷에 등록된 계절을 골라주세요.' : `${weatherLabel}를 선택하거나 계절을 직접 골라주세요.`}
            </p>
          </RecommendationAssistantMessage>

          <div className="ml-10 flex flex-wrap justify-end gap-2">
            {!registeredSeasons && (
              <div className="flex w-full justify-end sm:w-auto">
                <RecommendationQuickReply
                  delayMs={80}
                  onClick={() => onSelect('current-weather')}
                >
                  {weatherLabel}로 받기
                </RecommendationQuickReply>
              </div>
            )}
            {options.map((option, index) => (
              <RecommendationQuickReply
                key={option.value}
                delayMs={130 + index * 45}
                onClick={() => onSelect(option.value)}
              >
                {option.label}
              </RecommendationQuickReply>
            ))}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 justify-end">
        <RecommendationQuickReply secondary delayMs={330} onClick={onBack}>
          <span className="inline-flex items-center gap-1">
            <ChevronLeft size={13} /> {registeredSeasons ? '닫기' : '뒤로가기'}
          </span>
        </RecommendationQuickReply>
      </div>
    </section>
  )
}
