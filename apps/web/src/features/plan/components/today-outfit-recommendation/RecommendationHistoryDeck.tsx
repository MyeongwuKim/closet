import { useRef, useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import Stack from '../../../../components/react-bits/Stack'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import type { TodayRecommendationHistoryEntry } from '../../api/todayOutfitQueries'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'

interface RecommendationHistoryDeckProps {
  entries: TodayRecommendationHistoryEntry[]
  onSelect: (entry: TodayRecommendationHistoryEntry) => void
}

/** 이미 저장된 추천만 React Bits Stack으로 비교한다. 넘기기와 열기는 신규 추천이나 사용권 차감을 실행하지 않는다. */
export default function RecommendationHistoryDeck({ entries, onSelect }: RecommendationHistoryDeckProps) {
  const [index, setIndex] = useState(0)
  const controlRef = useRef<{ next: () => void }>(null)
  const current = entries[index] ?? entries[0]
  if (!current) return null
  return (
    <section className="recommendation-history-deck">
      <Stack
        cards={entries.map((entry) => (
          <div key={entry.id} className="history-deck-card">
            <div className="history-deck-photos">
              {entry.recommendation.items.slice(0, 5).map((item) => (
                <span key={item.id}><ClosetItemVisual item={item} compact /></span>
              ))}
            </div>
            <strong className="history-deck-title">{formatRecommendationHeadline(entry.recommendation.headline)}</strong>
          </div>
        ))}
        ariaLabel="저장된 추천 코디 카드, 오른쪽 방향키 또는 다음 카드 버튼으로 넘기기"
        controlRef={controlRef}
        layout="deck"
        visible={Math.min(3, entries.length)}
        spread={0.28}
        depth={0.24}
        radius={16}
        tilt={2}
        threshold={56}
        sendToBackOnClick={false}
        autoplay={false}
        onChange={setIndex}
        className="recommendation-stack"
      />
      <div className="history-deck-controls">
        <button type="button" onClick={() => controlRef.current?.next()} className="today-choice-button today-choice-secondary" disabled={entries.length < 2}>
          다음 카드 <ArrowRight size={17} aria-hidden="true" />
        </button>
        <p role="status" aria-live="polite" className="text-xs text-muted">{index + 1}/{entries.length}</p>
        <button type="button" onClick={() => onSelect(current)} className="today-choice-button today-choice-primary" aria-label={`${formatRecommendationHeadline(current.recommendation.headline)} 추천 설명 열기`}>
          추천 보기 <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
