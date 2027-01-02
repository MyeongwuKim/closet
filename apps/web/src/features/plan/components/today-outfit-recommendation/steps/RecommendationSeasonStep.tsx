import { ChevronLeft, CloudSun, Flower2, Leaf, Snowflake, Sun } from 'lucide-react'
import type { Season } from '@closet/types'
import { seasonOptions } from '../../../../../constants/seasons'
import {
  RecommendationAssistantMessage,
  RecommendationQuickReply,
} from '../RecommendationChatUi'
import type { RecommendationMode, SeasonChoice } from '../recommendationFlow'

const seasonIcons = { spring: Flower2, summer: Sun, autumn: Leaf, winter: Snowflake }

interface RecommendationSeasonStepProps {
  mode: RecommendationMode
  hasForecast: boolean
  registeredSeasons?: readonly Season[]
  onBack: () => void
  onSelect: (choice: SeasonChoice) => void
}

/** 날짜 추천의 예보·계절 또는 기준 옷에 등록된 계절을 고른다. */
export function RecommendationSeasonStep({
  mode,
  hasForecast,
  registeredSeasons,
  onBack,
  onSelect,
}: RecommendationSeasonStepProps) {
  const showWeather = !registeredSeasons && (mode !== 'selected' || hasForecast)
  const weatherLabel = mode === 'tomorrow' ? '내일 예보' : mode === 'selected' ? '이날 예보' : '현재 날씨'
  const options = registeredSeasons ? seasonOptions.filter(({ value }) => registeredSeasons.includes(value)) : seasonOptions

  return (
    <section
      className="flex h-full flex-col gap-2 py-1"
      aria-live="polite"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex min-h-full flex-col justify-center gap-5 py-1">
          <RecommendationAssistantMessage>
            <p className="font-black">계절 선택</p>
            <p className="mt-0.5 text-muted">
              {registeredSeasons ? '선택한 옷에 등록된 계절을 골라주세요.' : showWeather ? '날씨나 계절을 선택하세요.' : '입을 계절을 골라 주세요.'}
            </p>
          </RecommendationAssistantMessage>

          <div className="grid grid-cols-2 gap-3">
            {showWeather && (
              <RecommendationQuickReply option="weather" delayMs={80} onClick={() => onSelect('current-weather')}>
                <CloudSun size={19} aria-hidden="true" /> {weatherLabel}로 받기
              </RecommendationQuickReply>
            )}
            {options.map((option, index) => {
              const Icon = seasonIcons[option.value]
              return (
                <RecommendationQuickReply
                  key={option.value}
                  option="season"
                  delayMs={130 + index * 45}
                  onClick={() => onSelect(option.value)}
                >
                  <Icon size={22} aria-hidden="true" />
                  {option.label}
                </RecommendationQuickReply>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 justify-end">
        <RecommendationQuickReply secondary delayMs={330} onClick={onBack}>
          <span className="inline-flex items-center gap-1">
            <ChevronLeft size={13} /> {registeredSeasons || mode === 'selected' ? '닫기' : '뒤로가기'}
          </span>
        </RecommendationQuickReply>
      </div>
    </section>
  )
}
