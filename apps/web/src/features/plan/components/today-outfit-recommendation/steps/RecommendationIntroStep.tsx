import type { WardrobeItem } from '@closet/types'
import { isWardrobeRecommendationPaused } from '@closet/types/wardrobe-preferences'
import { ArrowUpRight, CloudSun } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { useWardrobeItemsQuery } from '../../../../closet/api/wardrobeQueries'
import { AiCreditActionButton } from '../../../../lookbook/components/AiCreditActionButton'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { parseConversationIntent } from '../../../utils/conversationIntent'
import { getSeasonForDate } from '../recommendationFlow'
import { ConversationComposer } from './ConversationComposer'
import './RecommendationIntroStep.css'

interface RecommendationIntroStepProps {
  date: string
  dayLabel: '오늘' | '내일'
  onRecommendWithWeather: () => void
  onSend: (text: string) => void
  initialText?: string
  onChooseConditions: () => void
}

const examples = [
  { text: '검은 아우터로 무채색 코디해 줘', fallback: '무채색으로 깔끔하게 입고 싶어', palette: ['#29292b', '#bab9b7', '#525157'] },
  { text: '청바지 입고 출근해도 될까?', fallback: '출근룩인데 너무 딱딱하지 않게', palette: ['#27334b', '#f5ecdc', '#496582'] },
  { text: '베이지 코트 입고 주말에 전시 보러 가', fallback: '주말에 전시 보러 가는데 뭐 입지?', palette: ['#c49c77', '#ffedd6', '#745145'] },
]

/** 보류하지 않은 계절 옷에서 예시를 고른다. 색상 원은 요청의 배색 예시이며 확정된 추천 결과가 아니다. */
function wardrobeExamples(items: WardrobeItem[], date: string) {
  const season = getSeasonForDate(date)
  const choices = items.filter(item => !item.archivedAt && item.classificationStatus === 'classified'
    && item.category && item.category !== 'other' && item.seasons.includes(season) && !isWardrobeRecommendationPaused(item, date))
  const matches = examples.map(({ text }) => parseConversationIntent(text, choices).garments[0]?.itemIds[0])
  const other = choices.filter(item => !matches.includes(item.id) && item.name.trim().length >= 2 && item.name.length <= 10)
  const usedNames = new Set<string>()
  return examples.map(({ text, palette, fallback }, index) => {
    if (matches[index]) return { text, palette }
    const next = other.find(item => !usedNames.has(item.name))
    if (!next) return { text: fallback, palette }
    usedNames.add(next.name)
    const color = next.colorMode === 'solid' && /^#[\da-f]{6}$/i.test(next.colorHex) ? next.colorHex : palette[0]
    const prompt = [`${next.name} 어떻게 입을까?`, `${next.name} 입고 출근할래`, `${next.name} 입고 주말에 카페 갈래`][index]
    return { text: prompt, palette: [color, ...palette.slice(1)] }
  })
}

/** 요청 예시를 편집하거나 날씨·계절을 골라 추천을 시작한다. 키보드가 열려도 입력창은 화면 아래에 남는다. */
export function RecommendationIntroStep({
  date, dayLabel, onRecommendWithWeather, onSend, initialText, onChooseConditions,
}: RecommendationIntroStepProps) {
  const wardrobe = useWardrobeItemsQuery()
  const suggestions = useMemo(() => wardrobeExamples(wardrobe.data ?? [], date), [wardrobe.data, date])
  const prompts = useMemo(() => suggestions.map(item => item.text), [suggestions])
  const composer = useRef<{ fill: (text: string) => void }>(null)

  return (
    <section className="recommendation-intro flex h-full min-h-0 flex-col gap-2 pb-[env(safe-area-inset-bottom)] text-ink">
      <div className="recommendation-intro__body flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain py-1">
        <div className="recommendation-intro__brand flex items-center gap-2 text-xs font-semibold">
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-ink font-serif text-lg text-surface">w.</span>
          웨어룸
        </div>
        <div className="recommendation-intro__intro ai-recommendation-chat-enter self-start rounded-2xl rounded-tl bg-canvas px-4 py-2.5">
          <h3 className="text-base font-semibold">{dayLabel} 뭐 입지?</h3>
          <p className="mt-0.5 text-sm text-muted">어디 가세요? 원하는 분위기도 알려주세요.</p>
        </div>
        <div className="recommendation-intro__examples my-auto flex flex-col items-end gap-2">
          <p className="recommendation-intro__hint text-xs text-muted">이런 건 어때요?</p>
          {suggestions.map(({ text, palette }, index) => (
            <button type="button" key={index} onClick={() => composer.current?.fill(text)}
              style={{ animationDelay: (90 + index * 55) + 'ms' }}
              className="ai-recommendation-chat-enter flex min-h-11 max-w-full items-center gap-2 rounded-2xl rounded-br border border-brand-secondary/45 px-3 py-2 text-left text-[13px] font-semibold text-brand-secondary-ink hover:bg-brand-secondary-soft">
              <span aria-hidden className="flex shrink-0 -space-x-1.5">
                {palette.map((color, index) => <span key={index} className="size-[17px] rounded-full border border-surface" style={{ backgroundColor: color }} />)}
              </span>
              <span className="min-w-0 break-keep wrap-anywhere">{text}</span>
              <ArrowUpRight className="shrink-0" size={14} />
            </button>
          ))}
        </div>
        <div className="flex shrink-0 gap-2">
          <AiCreditActionButton confirmInQuery hasCreditSummary kind="recommendation"
            label={`${dayLabel} 날씨로 바로 추천`} adLabel="광고 보고 추천받기" onClick={onRecommendWithWeather}
            className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-canvas px-2 text-xs font-bold hover:bg-brand-secondary-soft">
            <CloudSun size={16} />
          </AiCreditActionButton>
          <button type="button" onClick={onChooseConditions}
            className="min-h-11 shrink-0 rounded-xl border border-line px-4 text-xs font-bold hover:border-accent">
            조건 바꾸기
          </button>
        </div>
        <PreviewCreditSummary kind="recommendation" />
      </div>
      <p className="text-center text-[11px] text-muted">추천받기를 눌러야 사용권이 차감돼요.</p>
      <ConversationComposer ref={composer} initialText={initialText} examples={prompts} onSend={onSend} />
    </section>
  )
}
