import { useMemo, useState } from 'react'
import type {
  ClothingCategory,
  ColorMode,
  FashionItemAttributes,
  WardrobeItem,
} from '@closet/types'
import { ChevronRight, CircleCheck, CopyCheck } from 'lucide-react'
import {
  findSimilarWardrobeItems,
  type SimilarWardrobeItemMatch,
} from '../utils/similarWardrobeItems'
import { ClosetItemVisual } from './ClosetItemVisual'
import { WardrobeItemQuickViewModal } from './WardrobeItemQuickViewModal'

/** 전체 옷장 조회가 성공한 경우에만 비교할 목록을 제공한다. */
export type WardrobeComparisonCatalog =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; items: WardrobeItem[] }

interface SimilarWardrobeItemsProps {
  itemName: string
  imageUrl: string
  category: ClothingCategory
  subcategory: string
  colorName: string
  colorHex: string
  colorMode: ColorMode | null
  fashionAttributes: FashionItemAttributes | null
  catalog: WardrobeComparisonCatalog
}

const visibleMatchLimit = 4

const comparisonStatusCopy = {
  loading: {
    title: '옷장과 비교하는 중이에요',
    description: '옷장 목록을 불러오면 비슷한 옷을 확인할 수 있어요.',
  },
  error: {
    title: '옷장과 비교하지 못했어요',
    description: '옷장 목록을 불러오지 못했어요.',
  },
}

const kindLabels = {
  'near-duplicate': '색상·형태 매우 유사',
  'similar-design': '비슷한 형태',
  'similar-color': '비슷한 색감',
} as const

function getMatchBadge(
  match: SimilarWardrobeItemMatch,
  colorLabel: string,
) {
  if (match.kind === 'similar-color') {
    return `${colorLabel} ${match.colorSimilarityPercent}%`
  }
  if (match.kind === 'similar-design') {
    return `형태 ${match.designSimilarityPercent ?? match.similarityPercent}%`
  }
  return `종합 ${match.similarityPercent}%`
}

function getColorComparisonLabel(score: number, colorLabel: string) {
  return score >= 50 ? `${colorLabel} ${score}%` : `${colorLabel} 다름`
}

function getShapeComparisonLabel(score: number | null) {
  if (score === null) return '형태 정보 부족'
  return score >= 70 ? `형태 ${score}%` : '형태 다름'
}

function SimilarWardrobeItemCard({
  match,
  imageUrl,
  colorHex,
  onSelect,
}: {
  match: SimilarWardrobeItemMatch
  imageUrl: string
  colorHex: string
  onSelect: (item: WardrobeItem) => void
}) {
  const { item, kind, reasons, usesRepresentativeColorOnly } = match
  const colorLabel = usesRepresentativeColorOnly ? '대표색' : '색상'
  const kindLabel = kind === 'similar-color' && usesRepresentativeColorOnly
    ? '비슷한 대표색'
    : kindLabels[kind]

  const score = getMatchBadge(match, colorLabel)
  const color = getColorComparisonLabel(match.colorSimilarityPercent, colorLabel)
  const shape = getShapeComparisonLabel(match.designSimilarityPercent)
  const details = kind === 'near-duplicate' ? [color, shape] : [kind === 'similar-color' ? shape : color]

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="flex w-full items-center gap-2 py-3 text-left hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent min-[370px]:gap-3"
      aria-label={`${item.name} 상세정보 보기`}
      aria-description={[kindLabel, score, ...details, ...reasons].join(' · ')}
    >
      <span className="flex shrink-0 gap-1 text-xs text-muted">
        <span className="grid justify-items-center gap-1">
          <img src={imageUrl} alt="추가할 옷" className="size-14 rounded-lg bg-[#edeae3] object-contain p-1 min-[370px]:size-16 sm:size-20" />
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: colorHex }} aria-label="추가할 옷의 대표 색상" />
            새 옷
          </span>
        </span>
        <span className="grid justify-items-center gap-1">
          <span className="grid size-14 place-items-center overflow-hidden rounded-lg bg-[#edeae3] min-[370px]:size-16 sm:size-20 [&>svg]:drop-shadow-sm">
            <ClosetItemVisual item={item} compact />
          </span>
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: item.colorHex }} aria-label={`${item.name}의 대표 색상`} />
            보유
          </span>
        </span>
      </span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex items-center justify-between gap-1">
          <span className="truncate text-sm font-bold">{item.name}</span>
          <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
        </span>
        <span className="truncate text-xs text-muted">{item.subcategory} · {item.colorDetailName ?? item.colorName}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <strong className="rounded-md bg-brand-secondary-soft px-1.5 py-1 font-semibold text-brand-secondary-ink">{score}</strong>
          {details.map((label) => <span key={label}>{label}</span>)}
        </span>
        <span className="text-xs leading-4 break-words text-muted">{reasons.join(' · ') || kindLabel}</span>
      </span>
    </button>
  )
}

/** 옷 추가 확인 화면에서 전체 옷장 비교 상태와 유사 후보의 상세 보기를 표시한다. */
export function SimilarWardrobeItems({
  itemName,
  imageUrl,
  category,
  subcategory,
  colorName,
  colorHex,
  colorMode,
  fashionAttributes,
  catalog,
}: SimilarWardrobeItemsProps) {
  const [detailItem, setDetailItem] = useState<WardrobeItem | null>(null)
  const wardrobeItems = catalog.status === 'ready' ? catalog.items : null
  const matches = useMemo(
    () => {
      if (!wardrobeItems) return []
      return findSimilarWardrobeItems(
        {
          itemName,
          category,
          subcategory,
          colorName,
          colorHex,
          colorMode,
          fashionAttributes,
        },
        wardrobeItems,
        wardrobeItems.length,
      )
    },
    [
      category,
      colorHex,
      colorMode,
      colorName,
      fashionAttributes,
      itemName,
      subcategory,
      wardrobeItems,
    ],
  )
  const visibleMatches = matches.slice(0, visibleMatchLimit)
  const hasMatches = matches.length > 0
  const statusCopy = catalog.status === 'ready' ? null : comparisonStatusCopy[catalog.status]

  if (catalog.status === 'ready' && !hasMatches) {
    return (
      <p role="status" className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
        <CircleCheck size={15} className="text-success" aria-hidden="true" />
        겹치는 옷은 없어요
      </p>
    )
  }

  return (
    <section
      className="mt-4 min-w-0 border-t border-line pt-4"
      aria-labelledby="similar-wardrobe-title"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sage">
          <CopyCheck size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0" role={catalog.status === 'error' ? 'alert' : 'status'}>
          <h3 id="similar-wardrobe-title" className="font-bold">
            {statusCopy?.title ?? `비슷한 옷 ${matches.length}벌`}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            {statusCopy?.description ?? (matches.length > visibleMatchLimit
              ? `유사도가 높은 ${visibleMatchLimit}개를 보여드려요.`
              : '보유한 옷을 눌러 상세 정보를 확인하세요.')}
          </p>
        </div>
      </div>

      {catalog.status === 'error' && (
        <button
          type="button"
          className="mt-3 min-h-11 rounded-lg border border-line bg-white px-3 text-xs font-bold hover:border-ink"
          onClick={catalog.retry}
        >
          다시 확인
        </button>
      )}

      {hasMatches && (
        <div className="mt-1 divide-y divide-line">
          {visibleMatches.map((match) => (
            <SimilarWardrobeItemCard
              key={match.item.id}
              match={match}
              imageUrl={imageUrl}
              colorHex={colorHex}
              onSelect={setDetailItem}
            />
          ))}
        </div>
      )}

      {detailItem && (
        <WardrobeItemQuickViewModal
          item={detailItem}
          onClose={() => setDetailItem(null)}
        />
      )}
    </section>
  )
}
