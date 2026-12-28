import type { WardrobeItem } from '@closet/types'
import { isWardrobeRecommendationPaused } from '@closet/types/wardrobe-preferences'
import { ArrowUpRight, CloudSun, Leaf, Shirt } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useWardrobeItemsQuery } from '../../../../closet/api/wardrobeQueries'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { useAiCreditAction } from '../../../../lookbook/hooks/useAiCreditAction'
import { matchRequest } from '../matchRequest'
import { getSeasonForDate } from '../recommendationFlow'
import { ConversationComposer } from './ConversationComposer'
import { RecommendationItemPicker } from './RecommendationItemPicker'
import './RecommendationIntroStep.css'

interface RecommendationIntroStepProps {
  date: string
  dayLabel: '오늘' | '내일'
  onRecommendWithWeather: () => void
  onPickItem: (item: WardrobeItem, text: string) => void
  onSend: (text: string) => void
  initialText?: string
  onChooseConditions: () => void
}

/** 계절에 맞는 내 옷을 예시로 보여 주되 직접 선택 목록에서는 다른 계절 옷도 고를 수 있다. */
function wardrobeExamples(items: WardrobeItem[], date: string) {
  const season = getSeasonForDate(date)
  const current = items.filter(item => item.seasons.includes(season))
  const outer = matchRequest('검정 아우터', current)[0]
  const favorite = current.find(item => item.name.trim().length >= 2 && item.name.length <= 9)
  const dateLook = outer ? '검정 아우터로 데이트룩 골라 줘'
    : favorite ? `${favorite.name} 입고 데이트 갈래` : '저녁 데이트에 뭐 입을까?'
  return ['출근룩 만들어 줘', dateLook]
}

/** 날씨·옷·계절을 고르거나 원하는 코디를 직접 적는다. 옷을 둘러보는 동안 입력한 초안은 보존한다. */
export function RecommendationIntroStep({
  date, dayLabel, onRecommendWithWeather, onPickItem, onSend, initialText, onChooseConditions,
}: RecommendationIntroStepProps) {
  const wardrobe = useWardrobeItemsQuery()
  const items = useMemo(() => (wardrobe.data ?? []).filter(item =>
    !item.archivedAt && item.classificationStatus === 'classified' && item.category && item.category !== 'other'
    && item.seasons.length && !isWardrobeRecommendationPaused(item, date)), [wardrobe.data, date])
  const prompts = useMemo(() => wardrobeExamples(items, date), [items, date])
  const composer = useRef<{ fill: (text: string) => void; getText: () => string }>(null)
  const [picking, setPicking] = useState(false)
  const pickButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const weather = useAiCreditAction('recommendation', true, true)
  const checking = weather.isChecking || weather.isPending
  const weatherLabel = checking ? '확인 중…' : weather.requiresAd
    ? weather.usesWallet ? '광고 보고 충전' : '광고 보고 추천받기'
    : `${dayLabel} 날씨로 바로 추천`

  useLayoutEffect(() => {
    if (!picking && returnFocus.current) {
      pickButton.current?.focus({ preventScroll: true })
      returnFocus.current = false
    }
  }, [picking])

  return <>
    <section className={`recommendation-intro h-full min-h-0 flex-col gap-2 pb-[env(safe-area-inset-bottom)] text-ink ${picking ? 'hidden' : 'flex'}`}>
      <div className="recommendation-intro__body flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        <div className="recommendation-intro__intro">
          <h3 className="text-[1.375rem] font-bold tracking-tight">{dayLabel} 뭐 입지?</h3>
          <p className="mt-1 break-keep text-sm text-muted">입고 싶은 옷이나 원하는 분위기를 알려주세요.</p>
        </div>
        <div className="recommendation-intro__shortcuts grid shrink-0 grid-cols-3 gap-2">
          <button type="button" disabled={checking} aria-label={weatherLabel} onClick={() => void weather.execute(onRecommendWithWeather)}>
            <CloudSun aria-hidden />
            <span>{checking || weather.requiresAd ? weatherLabel : `${dayLabel} 날씨`}</span>
          </button>
          <button type="button" ref={pickButton} disabled={weather.isPending} onClick={() => setPicking(true)}>
            <Shirt aria-hidden />
            <span>옷 선택</span>
          </button>
          <button type="button" disabled={weather.isPending} onClick={onChooseConditions}>
            <Leaf aria-hidden />
            <span>계절 선택</span>
          </button>
        </div>
        <div className="recommendation-intro__examples flex shrink-0 flex-col gap-2">
          <p className="text-sm font-semibold">이렇게 말해 보세요</p>
          {prompts.map((text, index) => (
            <button type="button" key={index} onClick={() => composer.current?.fill(text)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line px-3.5 py-2 text-left text-sm font-medium hover:bg-canvas">
              <span className="min-w-0 break-keep wrap-anywhere">{text}</span>
              <ArrowUpRight aria-hidden className="shrink-0 text-accent" size={17} />
            </button>
          ))}
        </div>
        <div className="recommendation-intro__balance mt-auto shrink-0">
          <PreviewCreditSummary kind="recommendation" />
          <p className="text-center text-xs text-muted">추천받기를 눌러야 사용권이 차감돼요.</p>
        </div>
      </div>
      <ConversationComposer ref={composer} disabled={weather.isPending} initialText={initialText} examples={prompts} onSend={onSend} />
    </section>
    {picking && <RecommendationItemPicker items={items} loading={wardrobe.isPending} failed={wardrobe.isError}
      onRetry={() => void wardrobe.refetch()} onBack={() => { returnFocus.current = true; setPicking(false) }} onPickItem={item => onPickItem(item, composer.current?.getText() ?? '')} />}
  </>
}
