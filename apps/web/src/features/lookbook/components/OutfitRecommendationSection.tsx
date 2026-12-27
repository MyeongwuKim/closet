import { useContext } from 'react'
import type {
  OutfitMatchRelation,
  OutfitRecommendation,
  OutfitRecommendationColor,
  WardrobeItem,
} from '@closet/types'
import { ChevronLeft, ChevronRight, RefreshCw, Shirt } from 'lucide-react'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { StudioColorCandidates } from '../contexts/StudioColorCandidates'
import { filterOutfitItems } from '../utils/outfitItemFilters'
import { AiCreditActionButton } from './AiCreditActionButton'
import { OutfitRecommendationLoading } from './OutfitRecommendationLoading'
import {
  matchesOutfitSelectionCategory,
  outfitSelectionLabels,
  type OutfitSelectionCategory,
} from '../utils/outfitSelection'

export type RecommendationMode = 'items' | 'colors'

export interface MatchCandidatePreview {
  item: WardrobeItem
  relation: OutfitMatchRelation
  label: string
  reason: string
}

const relationLabels: Record<OutfitMatchRelation, string> = {
  'clean-contrast': '깔끔한 대비',
  'tone-on-tone': '톤온톤',
  'tone-in-tone': '톤인톤',
  'soft-balance': '부드러운 조합',
  accent: '포인트 조합',
  'design-balance': '디자인 균형',
}

// 이전에 받은 결과도 추가 추천 요청 없이 같은 방식으로 표시한다.
const inconclusiveReasons = new Set([
  '색 정보가 부족하거나 단색으로 확인되지 않아 세부 색 관계를 확정하지 않았어요.',
  '고른 옷 모두와 대표색을 비교했으며, 특정 톤 조합으로 확정하지는 않았어요.',
])

/** 색 관계를 판단하지 못한 경우 등록된 무늬·단색 구성만 설명한다. 근거가 없으면 색상명만 남긴다. */
function presentCandidate(selected: WardrobeItem[], candidate: OutfitRecommendation['candidates'][number]): MatchCandidatePreview {
  const { item, relation, reason } = candidate
  if (reason.trim() && !inconclusiveReasons.has(reason.trim())) {
    return { item, relation, reason, label: relationLabels[relation] }
  }
  const label = item.colorDetailName || item.colorName
  if (item.colorMode === 'solid') {
    if (selected.some(garment => garment.colorMode === 'patterned')) {
      return { item, relation, label, reason: '단색이라 고른 옷의 무늬가 돋보여요.' }
    }
    if (selected.some(garment => garment.colorMode === 'multicolor')) {
      return { item, relation, label, reason: '여러 색이 들어간 옷에 단색을 더해 차분하게 맞춰요.' }
    }
  }
  if (item.colorMode === 'patterned' && selected.length && selected.every(garment => garment.colorMode === 'solid')) {
    return { item, relation, label, reason: '단색으로 맞춘 코디에 무늬로 포인트를 줘요.' }
  }
  return { item, relation, label, reason: '' }
}

/** 조회 결과를 탭별로 보여준다. 옷 후보를 누르면 상세를 열도록 값을 전달한다. */
export function RecommendationResults({
  category,
  mode,
  isLoading,
  isError,
  recommendation,
  selectedItems,
  availableItems,
  onRetry,
  onCandidateSelect,
  onColorSelect,
}: {
  category: OutfitSelectionCategory
  mode: RecommendationMode
  isLoading: boolean
  isError: boolean
  recommendation?: OutfitRecommendation
  selectedItems: WardrobeItem[]
  availableItems: WardrobeItem[]
  onRetry: () => void
  onCandidateSelect: (candidate: MatchCandidatePreview) => void
  onColorSelect: (color: Pick<OutfitRecommendationColor, 'name' | 'hex'>) => void
}) {
  const categoryLabel = outfitSelectionLabels[category]
  const colorCandidates = useContext(StudioColorCandidates)
  const candidates = (recommendation?.candidates ?? []).filter((candidate) =>
    matchesOutfitSelectionCategory(candidate.item, category) && availableItems.some(item => item.id === candidate.item.id),
  ).map(candidate => presentCandidate(selectedItems, candidate))
  const recommendedColors = recommendation?.recommendedColors ?? []

  if (isError) {
    return (
      <div className="flex min-h-32 flex-col items-center justify-center rounded-2xl bg-surface px-4 text-center">
        <strong className="text-sm font-black">추천을 불러오지 못했어요</strong>
        <AiCreditActionButton
          kind="recommendation"
          label="다시 추천받기"
          adLabel="광고 보고 사용권 얻기"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-xs font-bold text-white"
        >
          <RefreshCw size={15} aria-hidden="true" />
        </AiCreditActionButton>
      </div>
    )
  }

  if (isLoading || !recommendation) {
    return <OutfitRecommendationLoading category={category} mode={mode} />
  }

  if (mode === 'colors') {
    return recommendedColors.length > 0 ? (
      <div className="divide-y divide-line">
        {recommendedColors.slice(0, 3).map((color) => {
          const count = filterOutfitItems(colorCandidates, {
            query: '', season: null, color: color.name, includeColorAliases: true,
          }).length
          return (
            <button
              type="button"
              onClick={() => onColorSelect(color)}
              className="flex min-h-14 w-full items-center gap-2.5 py-2 text-left hover:bg-canvas focus-visible:outline-accent"
              aria-label={`${color.name} 색상의 ${categoryLabel} 아이템 옷장에서 보기`}
              aria-description={`${color.reason} · ${count}벌`}
              key={`${color.role}:${color.hex}`}
            >
              <span
                className="size-9 shrink-0 rounded-full border border-black/10"
                style={{ backgroundColor: color.hex }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <strong className="block text-sm">{color.name}</strong>
                <span className="mt-0.5 block text-xs leading-4 break-keep text-muted">{color.reason}</span>
              </span>
              <span className="inline-flex shrink-0 items-center text-xs font-bold text-accent">
                {count ? `${count}벌 보기` : '조건 조정'} <ChevronRight size={14} aria-hidden="true" />
              </span>
            </button>
          )
        })}
      </div>
    ) : (
      <div className="rounded-2xl border border-dashed border-line bg-surface px-4 py-10 text-center text-sm font-bold">
        추천할 색상 조합을 찾지 못했어요.
      </div>
    )
  }

  return candidates.length > 0 ? (
    <div className="grid grid-cols-3 gap-2 py-2">
      {candidates.map((candidate) => (
        <button
          type="button"
          onClick={() => onCandidateSelect(candidate)}
          className="flex min-w-0 flex-col text-left hover:text-accent"
          key={candidate.item.id}
        >
          <span className="flex h-[clamp(60px,10dvh,116px)] w-full items-center justify-center overflow-hidden rounded-xl bg-canvas">
            <ClosetItemVisual item={candidate.item} compact />
          </span>
          {candidate.label && <span className="mt-2 flex items-center gap-1 px-1 text-[10px] font-bold text-accent">
            {candidate.relation === 'design-balance' ? (
              <Shirt size={11} aria-hidden="true" />
            ) : (
              <span
                className="size-2 rounded-full border border-black/10"
                style={{ backgroundColor: candidate.item.colorHex }}
                aria-hidden="true"
              />
            )}
            {candidate.label}
          </span>}
          <strong className="mt-1 block w-full truncate px-1 text-xs">{candidate.item.name}</strong>
          {candidate.reason && <span className="mt-0.5 block px-1 pb-1 text-[10px] leading-4 text-muted">
            {candidate.reason}
          </span>}
        </button>
      ))}
    </div>
  ) : (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-4 py-10 text-center">
      <strong className="text-sm font-black">추천할 수 있는 {categoryLabel} 아이템이 없어요</strong>
      <p className="mt-2 text-xs leading-5 text-muted">옷장 목록에서 직접 골라보세요.</p>
    </div>
  )
}

/** 선택한 추천 후보와 이유를 상세 시트에 보여주고, 추가 버튼은 부모의 선택 동작을 실행한다. */
export function RecommendationCandidateDetail({
  candidate,
  replacing,
  onClose,
  onConfirm,
}: {
  candidate: MatchCandidatePreview
  replacing: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <section
      className="absolute inset-0 z-20 flex min-h-0 flex-col overflow-hidden bg-surface text-ink"
      role="dialog"
      aria-labelledby="recommendation-item-title"
      aria-modal="true"
    >
      <div className="flex min-h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <button
          type="button"
          onClick={onClose}
          className="flex size-11 items-center justify-center rounded-full hover:bg-canvas"
          aria-label="추천 목록으로 돌아가기"
          autoFocus
        >
          <ChevronLeft size={21} aria-hidden="true" />
        </button>
        <span className="text-[10px] font-black tracking-[0.12em] text-brand-secondary-ink">STYLE ASSIST</span>
        <span className="size-11" aria-hidden="true" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        <div className="mt-4 flex h-44 items-center justify-center overflow-hidden rounded-2xl bg-canvas sm:h-52">
          <ClosetItemVisual item={candidate.item} />
        </div>
        <div className="pt-4">
          {candidate.label && <span className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
            {candidate.relation === 'design-balance' ? (
              <Shirt size={13} aria-hidden="true" />
            ) : (
              <span
                className="size-3 rounded-full border border-black/10"
                style={{ backgroundColor: candidate.item.colorHex }}
                aria-hidden="true"
              />
            )}
            {candidate.label}
          </span>}
          <h2 id="recommendation-item-title" className="mt-1 text-lg font-semibold">
            {candidate.item.name}
          </h2>
          {candidate.reason && <p className="mt-2 text-sm leading-6 text-muted">{candidate.reason}</p>}
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-[0.8fr_1.2fr] gap-2 border-t border-line bg-surface px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-xl border border-line bg-canvas px-4 text-sm font-bold"
        >
          취소
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="min-h-11 rounded-xl bg-accent px-4 text-sm font-bold text-white"
        >
          {replacing ? '이 옷으로 바꾸기' : '코디에 추가'}
        </button>
      </div>
    </section>
  )
}
