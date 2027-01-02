import { RecommendationCriteria } from './RecommendationCriteria'
import { getRecommendationCriteria } from './selectionCriteria'
import { useEffect } from 'react'
import type { Season, TodayOutfitRecommendation, WardrobeItem } from '@closet/types'
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import {
  getOutfitStyleLabel,
  type OutfitStyle,
} from '../../../../constants/styleOptions'
import { seasonLabels } from '../../../../constants/seasons'
import { getColorSchemeLabel, type ColorScheme } from '../../data/colorSchemes'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { splitRecommendationSummary } from '../../utils/recommendationText'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'

interface RecommendationExplanationDialogProps {
  stylingPoint?: string | null
  headline: string
  summary: string
  reasons: string[]
  selectionCriteria?: TodayOutfitRecommendation['selectionCriteria']
  season: Season
  style: OutfitStyle | null
  colorScheme?: ColorScheme
  /** false이면 요청한 색감 대신 기본 조합으로 추천한 이유를 알린다. */
  colorSchemeApplied?: boolean
  items: WardrobeItem[]
  dayLabel?: string
  closeLabel?: string
  backLabel?: string
  onClose: () => void
  onOpenDetails: () => void
}

/** 이름이 일치하는 옷이 두 벌로 확정될 때만 사진을 붙인다. 동명 상품과 이전 기록은 텍스트로 남긴다. */
function comparisonItems(point: string, items: WardrobeItem[]) {
  const names = point.split(' × ')
  if (names.length !== 2 || names[0] === names[1]) return
  const matches = names.map(name => items.filter(item => item.name.trim().replace(/\s+/gu, ' ') === name))
  if (matches.every(group => group.length === 1)) return matches.map(group => group[0])
}

/** 추천 결과·기록에서 연 설명을 공통 높이의 하단 시트에 표시한다. 긴 설명만 내부에서 스크롤하며 구성 편집 버튼과 돌아가기 동작은 유지한다. */
export function RecommendationExplanationDialog({
  stylingPoint,
  headline,
  summary,
  reasons,
  selectionCriteria,
  season,
  style,
  colorScheme = 'auto',
  colorSchemeApplied = true,
  items,
  dayLabel = '오늘',
  closeLabel = '추천 설명 닫기',
  backLabel,
  onClose,
  onOpenDetails,
}: RecommendationExplanationDialogProps) {
  const criteria = getRecommendationCriteria({ selectionCriteria, items })
  const isColorSchemeFallback =
    colorScheme !== 'auto' && !colorSchemeApplied
  // 개인 체감은 추천 기준으로 별도 표시하고 배색 대체 사유는 아래 안내에서 한 번만 보여 준다.
  const thermal = reasons.find(reason => reason.startsWith('비슷한 평균 기온에서 남긴 체감 기록을 참고해'))
  const { lead, details } = splitRecommendationSummary(summary)
  const points = [...new Set([...details, ...reasons])].filter(reason => reason !== thermal && !lead.includes(reason) &&
    reason !== '선택한 색감 조건을 충족하지 못해 기본 조합을 골랐어요.')
  const pair = comparisonItems(points[0] ?? '', items)
  const notes = pair ? points.slice(1) : points
  const recommendationLabel = style
    ? getOutfitStyleLabel(style)
    : isColorSchemeFallback
      ? '기본 추천'
      : colorScheme === 'auto'
        ? '옷장 추천'
        : getColorSchemeLabel(colorScheme)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      onClose()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [onClose])

  return createPortal(
    <div
      className="option-picker-backdrop fixed inset-0 z-[120] flex items-end justify-center bg-ink/20"
      onMouseDown={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="ai-recommendation-sheet ai-recommendation-sheet--flow flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-line border-b-0 bg-surface shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recommendation-explanation-title"
      >
        <span className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line" aria-hidden="true" />
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-4">
          {backLabel && (
            <button
              type="button"
              onClick={onClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-canvas"
              aria-label={backLabel}
              autoFocus
            >
              <ChevronLeft size={20} />
            </button>
          )}
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sage">
            <Sparkles size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="recommendation-explanation-title"
              className="text-base font-semibold"
            >
              {stylingPoint ? '스타일링 포인트' : '이 조합을 추천한 이유'}
            </h2>
          </div>
          {!backLabel && (
            <button
              type="button"
              onClick={onClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-canvas"
              aria-label={closeLabel}
              autoFocus
            >
              <X size={20} />
            </button>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          {stylingPoint ? (
            <>
              <div className="flex h-36 gap-2 rounded-2xl bg-canvas p-3">
                {items.map(item => (
                  <div className="flex min-w-0 flex-1 items-center justify-center" key={item.id}>
                    <ClosetItemVisual item={item} compact />
                  </div>
                ))}
              </div>
              <p className="mt-4 break-keep text-sm leading-6 text-ink/85 wrap-anywhere">{stylingPoint}</p>
            </>
          ) : criteria ? (
            <RecommendationCriteria criteria={criteria} items={items} />
          ) : (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1.5 text-[11px] font-black text-accent">
                <Sparkles size={12} /> {seasonLabels[season]} · {recommendationLabel}
              </span>
              <h3 className="mt-3 break-keep text-lg leading-7 font-semibold tracking-[-0.025em] wrap-anywhere">
                {formatRecommendationHeadline(headline)}
              </h3>
              <p className="mt-1.5 break-keep text-sm leading-6 text-muted wrap-anywhere">{lead}</p>
            </>
          )}
          {isColorSchemeFallback && (
            <div
              className="mt-3 rounded-xl border border-accent/20 bg-accent/5 px-3 py-2.5 text-xs leading-5 text-ink"
              role="status"
            >
              <strong className="block font-black">
                {getColorSchemeLabel(colorScheme)} 조합을 찾지 못했어요
              </strong>
              <span className="block text-muted">
                대신 다른 색으로 맞췄어요.
              </span>
            </div>
          )}

          {!criteria && thermal && <p className="mt-3 text-xs leading-5 text-muted">{thermal}</p>}
          {!criteria && pair && (
            <div role="group" aria-label="비교한 옷" className="mt-4 grid grid-cols-2 gap-3">
              {pair.map(item => (
                <figure className="min-w-0" key={item.id}>
                  <div aria-hidden="true" className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-canvas">
                    <ClosetItemVisual item={item} />
                  </div>
                  <figcaption className="mt-2 flex items-start gap-1.5 text-sm leading-5 font-semibold break-keep wrap-anywhere">
                    {item.colorMode === 'solid' && /^#[a-f0-9]{6}$/i.test(item.colorHex) && (
                      <span aria-hidden="true" className="mt-1 size-3 shrink-0 rounded-full border border-ink/15" style={{ backgroundColor: item.colorHex }} />
                    )}
                    {item.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          {!criteria && notes.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">조합 포인트</h3>
              <ol className="mt-3 space-y-3">
                {notes.map((reason, index) => (
                  <li
                    className="flex items-start gap-2.5 text-sm leading-6 text-ink"
                    key={`${reason}-${index}`}
                  >
                    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-sage text-xs font-semibold text-accent">{index + 1}</span>
                    <span className="break-keep wrap-anywhere">{reason}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-line bg-canvas/45 p-3">
          <button
            type="button"
            onClick={onOpenDetails}
            className="flex w-full items-center gap-3 rounded-2xl bg-ink p-2.5 text-left text-white transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <span className={`grid h-12 shrink-0 grid-rows-2 gap-0.5 rounded-xl bg-white/12 p-1 ${items.length > 4 ? 'w-16 grid-cols-3' : 'w-12 grid-cols-2'}`}>
              {items.map((item) => (
                <span
                  className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded bg-white/90"
                  key={item.id}
                >
                  <ClosetItemVisual item={item} compact />
                </span>
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block text-sm">코디 구성 보기</strong>
              <span className="mt-0.5 block truncate text-[10px] text-white/70">
                옷 바꾸기 · {dayLabel} 일정에 담기
              </span>
            </span>
            <ChevronRight className="shrink-0" size={18} />
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
