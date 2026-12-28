import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Thermometer, X } from 'lucide-react'
import { InfiniteScrollFooter } from '../../../components/InfiniteScrollFooter'
import { useTemperatureWearHistory } from '../api/wearHistoryQueries'
import { WearHistoryCard, WearHistoryCardSkeleton } from './WearHistoryCard'
import { WearHistoryDetail } from './WearHistoryDetail'
import { createWearHistoryPath, formatWearTemperature, readTemperatureFilter } from '../utils/temperatureHistory'
import type { WearHistoryGroup } from '../types'

interface Props {
  date: string
  from: string
  temperature: number | null
  temperaturePending: boolean
  temperatureSource: '예보' | '착용 기록'
  onClose: () => void
}

/** 하루 플래너의 선택일 기온에 맞는 실제 착용 코디만 조회한다. 전체 기록 화면과 날짜 배정 상세를 재사용한다. */
export function PlanWearHistorySheet({ date, from, temperature, temperaturePending, temperatureSource, onClose }: Props) {
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(`${date}T00:00:00`))
  const filter = readTemperatureFilter(new URLSearchParams({ range: 'near', temperature: temperature == null ? '' : String(temperature) }))
  const history = useTemperatureWearHistory({ ...filter.input, feeling: null, limit: 12 }, !temperaturePending)
  const groups = history.data?.pages.flatMap((page) => page.items) ?? []
  const [selected, setSelected] = useState<WearHistoryGroup | null>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const selectedButtonRef = useRef<HTMLElement | null>(null)
  const isLoading = temperaturePending || history.isPending

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  return createPortal(
    <div className="option-picker-backdrop fixed inset-0 z-[80] flex items-end justify-center bg-ink/25" onMouseDown={(event) => {
      if (!selected && event.target === event.currentTarget) onClose()
    }}>
      <section data-empty={!isLoading && !groups.length} ref={sheetRef} className="option-sheet-enter plan-wear-history-sheet flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.5rem] border border-line bg-surface shadow-2xl"
        role="dialog" aria-modal="true" aria-label="기온별 착용 코디" inert={selected !== null}
        onKeyDown={(event) => {
          if (selected) return
          if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          }
          if (event.key !== 'Tab') return
          const focusable = Array.from(sheetRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]') ?? [])
          const first = focusable[0]
          const last = focusable.at(-1)
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
        }}>
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
          <Thermometer size={20} strokeWidth={1.6} className="shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">입었던 코디</h2>
            <p className="mt-1 flex flex-wrap gap-x-1 text-xs text-muted">
              <span className="font-semibold text-ink">{dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{temperaturePending ? '기온 확인 중' : filter.temperature !== null
                ? `${temperatureSource} ${formatWearTemperature(filter.temperature)} 기준`
                : '기온 정보 없음 · 전체 착용 기록'}</span>
            </p>
          </div>
          <button type="button" autoFocus aria-label="착용 코디 목록 닫기" onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted"><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-4 py-4">
          {isLoading ? <div role="status" aria-label="착용 기록 로딩 중" className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, index) => <WearHistoryCardSkeleton key={index} />)}
          </div> : history.isError && groups.length === 0 ? <div role="alert" className="py-12 text-center">
            <p className="text-sm">착용 기록을 불러오지 못했어요.</p>
            <button type="button" onClick={() => void history.refetch()} className="mt-3 min-h-11 rounded-xl border border-line px-5 text-sm font-semibold">다시 불러오기</button>
          </div> : groups.length === 0 ? <div className="py-8 text-center">
            <p className="text-sm font-semibold">{filter.temperature !== null ? '비슷한 기온에 입었던 코디가 없어요.' : '아직 착용 기록이 없어요.'}</p>
            {filter.temperature === null && <p className="mt-2 text-xs text-muted">플래너에서 ‘입었어요’를 누르면 착용 기록이 남아요.</p>}
          </div> : <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">{groups.map((group) => <WearHistoryCard key={group.id} group={group} onOpen={() => {
              selectedButtonRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
              setSelected(group)
            }} />)}</div>
            {(history.hasNextPage || history.isFetchingNextPage || history.isFetchNextPageError) && <InfiniteScrollFooter hasNextPage={Boolean(history.hasNextPage)}
              isFetching={history.isFetchingNextPage} isError={history.isFetchNextPageError} onLoadMore={() => history.fetchNextPage()} />}
          </>}
        </div>
        <footer className="shrink-0 border-t border-line px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <Link to={createWearHistoryPath(from, date, filter.temperature)} className="flex min-h-11 items-center justify-center text-sm font-semibold text-accent">전체 착용 기록 보기</Link>
        </footer>
      </section>
      {selected && <WearHistoryDetail key={selected.id} group={selected} initialDate={date} onClose={() => {
        setSelected(null)
        window.requestAnimationFrame(() => selectedButtonRef.current?.focus({ preventScroll: true }))
      }} />}
    </div>, document.body,
  )
}
