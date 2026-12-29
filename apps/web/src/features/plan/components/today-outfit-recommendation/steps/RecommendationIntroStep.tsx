import type { WardrobeItem } from '@closet/types'
import { CloudSun, Leaf, RefreshCw, Shirt } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useWardrobeItemsQuery } from '../../../../closet/api/wardrobeQueries'
import { ClosetItemVisual } from '../../../../closet/components/ClosetItemVisual'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { useAiCreditAction } from '../../../../lookbook/hooks/useAiCreditAction'
import { canSuggestWardrobeItem } from '../../../utils/conversationOutfit'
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

const photoCount = 4

/** 입력창이 비어 있을 때만 보여 줄 문장을 이번 계절의 옷으로 만든다. */
function wardrobeExamples(current: WardrobeItem[]) {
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
    item.seasons.length && canSuggestWardrobeItem(item, date)), [wardrobe.data, date])
  // 첫 화면에는 이번 계절의 사진만 보여 주고 ‘옷 선택’에서는 다른 계절의 옷도 찾을 수 있다.
  const season = getSeasonForDate(date)
  const seasonalItems = useMemo(() => items.filter(item => item.seasons.includes(season)), [items, season])
  const prompts = useMemo(() => wardrobeExamples(seasonalItems), [seasonalItems])
  const photos = seasonalItems.filter(item => item.imageUrl?.trim())
  const [start, setStart] = useState(0)
  const visible = photos.slice(0, photoCount).map((_, index) => photos[(start + index) % photos.length])
  const composer = useRef<{ getText: () => string }>(null)
  const pickItem = (item: WardrobeItem) => onPickItem(item, composer.current?.getText() ?? '')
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
        <div className="recommendation-intro__intro shrink-0">
          <h3 className="text-[1.375rem] font-bold tracking-tight">{dayLabel} 뭐 입지?</h3>
          <p className="mt-1 break-keep text-sm text-muted">약속이나 원하는 분위기를 자유롭게 적어 보세요.</p>
        </div>
        <div className="recommendation-intro__shortcuts grid shrink-0 grid-cols-3 border-y border-line">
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
        {visible.length > 0 && <div className="recommendation-intro__wardrobe shrink-0">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h4 className="font-bold tracking-tight">{dayLabel === '오늘' ? '오늘 끌리는 옷이 있나요?' : '내일 입고 싶은 옷이 있나요?'}</h4>
            {photos.length > photoCount && <button type="button" disabled={weather.isPending}
              className="flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-accent"
              onClick={() => setStart((start + photoCount) % photos.length)}>
              다른 옷 보기 <RefreshCw aria-hidden size={13} />
            </button>}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {visible.map(item => (
              <button type="button" key={item.id} aria-label={item.name + ' 선택'} disabled={weather.isPending}
                onClick={() => pickItem(item)} className="group min-w-0 rounded-xl">
                <span aria-hidden className="recommendation-intro__photo block overflow-hidden rounded-xl bg-canvas group-hover:bg-brand-secondary-soft">
                  <ClosetItemVisual item={item} compact />
                </span>
                <span className="mt-2 block truncate text-xs font-semibold">{item.name}</span>
              </button>
            ))}
          </div>
        </div>}
        <div className="recommendation-intro__balance mt-auto shrink-0">
          <PreviewCreditSummary kind="recommendation" />
          <p className="text-center text-xs text-muted">추천받기를 눌러야 사용권이 차감돼요.</p>
        </div>
      </div>
      <ConversationComposer ref={composer} disabled={weather.isPending} initialText={initialText} examples={prompts} onSend={onSend} />
    </section>
    {picking && <RecommendationItemPicker items={items} loading={wardrobe.isPending} failed={wardrobe.isError}
      onRetry={() => void wardrobe.refetch()} onBack={() => { returnFocus.current = true; setPicking(false) }} onPickItem={pickItem} />}
  </>
}
