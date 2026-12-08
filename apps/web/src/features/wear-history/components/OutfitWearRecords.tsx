import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTemperatureWearHistory } from '../api/wearHistoryQueries'
import { WearHistoryRecords } from './WearHistoryRecords'

/** 저장된 코디와 옷 구성이 정확히 같은 날짜별 착용 기록을 조회하고, 상세 목록은 펼쳐서 확인한다. */
export function OutfitWearRecords({ itemIds }: { itemIds: string[] }) {
  const history = useTemperatureWearHistory({ compositionItemIds: itemIds, limit: 1 }, itemIds.length > 0)
  const records = history.data?.pages[0]?.items[0]?.records
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const [isOpen, setIsOpen] = useState(false)

  // 펼친 기록이 하단 고정 버튼 아래에 잘리지 않도록 상세 화면의 스크롤 위치를 조정한다.
  useEffect(() => {
    if (!isOpen) return
    const frame = window.requestAnimationFrame(() => {
      if (!detailsRef.current?.open) return
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      detailsRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [isOpen, history.isPending])

  if (!itemIds.length) return null
  return <details ref={detailsRef} onToggle={(event) => setIsOpen(event.currentTarget.open)} className="group mt-4 border-b border-line">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
      <span className="flex-1">착용 기록</span>
      <span className="text-xs font-normal text-muted">{history.isPending ? '확인 중…' : history.isError ? '조회 실패' : `${records?.length ?? 0}회`}</span>
      <ChevronDown size={17} className="text-muted transition group-open:rotate-180" aria-hidden="true" />
    </summary>
    <p className="pb-2 text-xs leading-5 text-muted">이 코디와 똑같은 옷을 입었던 날을 모았어요.</p>
    {history.isError ? <p role="status" className="pb-4 text-sm text-muted">
      착용 기록을 불러오지 못했어요. <button type="button" onClick={() => void history.refetch()} className="font-semibold text-accent underline">다시 시도</button>
    </p> : history.isPending ? <p role="status" className="pb-4 text-xs text-muted">착용 기록을 확인 중이에요.</p> : records?.length ? <WearHistoryRecords records={records} /> : <p className="pb-4 text-xs text-muted">아직 이 코디의 착용 기록이 없어요.</p>}
  </details>
}
