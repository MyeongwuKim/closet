import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { WardrobeItem } from '@closet/types'
import { ChevronDown, History, Sparkles } from 'lucide-react'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { useOutfitRecommendationQuery } from '../api/outfitRecommendationQueries'
import { usePreviewCreditDialogStore } from '../stores/usePreviewCreditDialogStore'
import type { OutfitWardrobeItem } from '../types'
import { matchesOutfitSelectionCategory, outfitSelectionLabels, type OutfitSelectionCategory } from '../utils/outfitSelection'
import type { OutfitColorFilter } from './OutfitItemBrowser'
import { OutfitRecommendationChoice } from './OutfitRecommendationChoice'
import {
  RecommendationCandidateDetail,
  RecommendationResults,
  type MatchCandidatePreview,
  type RecommendationMode,
} from './OutfitRecommendationSection'
import './StudioRecommendation.css'

interface StudioRecommendationOptions {
  /** 과거 기록에 남은 삭제 옷은 기준 옷에서 제외하도록 현재 활성 옷장과 대조한다. */
  selectedItems: OutfitWardrobeItem[]
  items: WardrobeItem[]
  /** 현재 칸에서 실제로 고를 수 있는 옷만 추천 카드로 연다. */
  candidates: WardrobeItem[]
  category: OutfitSelectionCategory | null
  replacementItemId: string | null
  expanded?: boolean
  onOpen?: () => void
  onPick: (item: WardrobeItem) => void
  onColor: (color: OutfitColorFilter) => void
}

/**
 * 코디 작성과 수정에서 같은 사용권 확인·추천 결과를 공유한다.
 * 색상을 누르면 결과 탭을 유지한 채 부모가 옷장을 펼친다. 옷을 고르면 부모의 칸별 선택 규칙을 적용한다.
 */
export function useStudioRecommendation({
  selectedItems, items, candidates, category, replacementItemId, expanded, onOpen, onPick, onColor,
}: StudioRecommendationOptions) {
  const selectedIds = selectedItems.flatMap(({ id }) =>
    id !== replacementItemId && items.some(item => item.id === id && !item.archivedAt && item.classificationStatus === 'classified' && item.category)
      ? [id] : [],
  )
  const target = category === 'bag' || !selectedIds.length ? null : category
  const query = useOutfitRecommendationQuery(selectedIds, target)
  const hasItems = Boolean(target && candidates.some(item => matchesOutfitSelectionCategory(item, target)))
  const reusable = Boolean(query.data) || query.isFetching
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const results = useRef<HTMLElement>(null)
  const candidateTrigger = useRef<HTMLElement | null>(null)
  const [mode, setMode] = useState<RecommendationMode | 'choice' | null>(null)
  const [reopened, setReopened] = useState(false)
  const [candidate, setCandidate] = useState<MatchCandidatePreview | null>(null)

  // 기준 옷·계정·날짜·옷장이 달라지면 이전 사용권 확인 버튼과 후보를 즉시 제거한다.
  const scope = JSON.stringify([query.ownerId, query.day, query.revision, selectedIds, target])
  const [previousScope, setPreviousScope] = useState(scope)
  if (scope !== previousScope) {
    setPreviousScope(scope)
    setMode(null)
    setCandidate(null)
  }

  /** 화면만 접는다. 완료된 결과와 진행 중인 요청은 React Query에 남긴다. */
  const close = useCallback(() => {
    setMode(null)
    setCandidate(null)
  }, [])

  const returnToWardrobe = useCallback(() => {
    close()
    window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }, [close])

  const closeDetail = useCallback(() => {
    setCandidate(null)
    window.requestAnimationFrame(() => candidateTrigger.current?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    if (!mode || expanded) return
    // 사용권 충전창 또는 추천 색으로 연 옷장이 앞에 있으면 해당 화면의 닫기 처리를 우선한다.
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || usePreviewCreditDialogStore.getState().request) return
      if (mode !== 'choice' && !candidate) {
        const dialogs = document.querySelectorAll('[aria-modal="true"]:is([role="dialog"],[role="alertdialog"])')
        const top = dialogs.item(dialogs.length - 1)
        if (results.current?.closest('[inert]') || (top && !top.contains(results.current))) return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      if (candidate) closeDetail()
      else returnToWardrobe()
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [candidate, closeDetail, expanded, mode, returnToWardrobe])

  if (!target) return { action: null, panel: null, dialogs: null, close }
  const label = outfitSelectionLabels[target]
  const defaultMode = hasItems ? 'items' : 'colors'

  /** 새 요청은 공통 사용권 버튼에서 확인을 마친 경우에만 시작한다. */
  const request = () => {
    if (query.loadRecommendation() && mode === 'choice') setMode(defaultMode)
  }

  const action = (
    <button
      type="button"
      ref={trigger}
      className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent/10 px-3 text-xs font-bold text-accent"
      onClick={() => {
        onOpen?.()
        setReopened(Boolean(query.data))
        setMode(reusable ? defaultMode : 'choice')
      }}
    >
      <Sparkles size={15} aria-hidden="true" /> {reusable ? '결과 보기' : 'AI 추천'}
    </button>
  )

  const panel = mode && mode !== 'choice' ? (
    <section ref={results} className="studio-recommendation" role="region" aria-label="스타일 추천" inert={Boolean(candidate)}>
      <header className="flex shrink-0 items-center gap-2 text-accent">
        <Sparkles size={17} aria-hidden="true" />
        <h2 className="text-base font-bold">{label} 추천</h2>
        <button
          type="button"
          className="ml-auto inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-muted"
          onClick={returnToWardrobe}
          aria-label="옷장으로 돌아가기"
          autoFocus
        >
          내 옷장 <ChevronDown size={16} aria-hidden="true" />
        </button>
      </header>
      <div role="tablist" aria-label="스타일 제안 종류" className="flex shrink-0 items-center gap-4 border-b border-line">
        <button type="button" id={id + '-items'} role="tab" aria-label="내 옷장에서 찾기" aria-selected={mode === 'items'}
          aria-controls={id} disabled={!hasItems} onClick={() => setMode('items')}>
          추천 아이템
        </button>
        <button type="button" id={id + '-colors'} role="tab" aria-label="어울리는 색상 찾기" aria-selected={mode === 'colors'}
          aria-controls={id} onClick={() => setMode('colors')}>
          어울리는 색상
        </button>
        {query.data && <span role="presentation" className="ml-auto text-[11px] text-muted">전환 무료</span>}
      </div>
      <div key={mode} id={id} role="tabpanel" aria-labelledby={id + '-' + mode}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-live="polite">
        {reopened && query.data && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
            <History size={14} aria-hidden /> 이전 추천이에요. 사용권은 차감되지 않아요.
          </p>
        )}
        <RecommendationResults
          category={target}
          mode={mode}
          selectedItems={selectedItems.filter(item => selectedIds.includes(item.id))}
          availableItems={candidates}
          recommendation={query.data}
          isLoading={query.isFetching}
          isError={query.isError}
          onRetry={request}
          onCandidateSelect={value => {
            candidateTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            setCandidate(value)
          }}
          onColorSelect={({ name, hex }) => onColor({ name, hex, source: 'recommendation' })}
        />
      </div>
    </section>
  ) : null

  const dialogs = mode === 'choice' || candidate ? createPortal(
    <div
      className="fixed inset-0 z-[150] flex items-end justify-center bg-ink/40 sm:items-center"
      onMouseDown={event => {
        if (event.target !== event.currentTarget) return
        if (candidate) closeDetail()
        else returnToWardrobe()
      }}
      onKeyDown={event => trapDialogFocus(event, event.currentTarget)}
    >
      <div className={`relative w-full max-w-lg overflow-hidden rounded-t-3xl bg-surface sm:rounded-3xl ${candidate ? 'h-[min(510px,92dvh)]' : ''}`}>
        {candidate ? (
          <RecommendationCandidateDetail candidate={candidate} replacing={Boolean(replacementItemId)} onClose={closeDetail} onConfirm={() => {
            close()
            onPick(candidate.item)
          }} />
        ) : (
          <OutfitRecommendationChoice
            categoryLabel={label}
            hasClosetCandidates={hasItems}
            hasExistingRequest={reusable}
            onClose={returnToWardrobe}
            onRecommend={request}
          />
        )}
      </div>
    </div>,
    document.body,
  ) : null

  return { action, panel, dialogs, close }
}
