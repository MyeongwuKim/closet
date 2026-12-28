import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import {
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { useUiStore } from '../../../stores/useUiStore'
import { ClosetDetailHeader } from '../components/ClosetDetailHeader'
import { ClosetDetailSummary } from '../components/ClosetDetailSummary'
import { ClosetDetailInformation } from '../components/ClosetDetailInformation'
import { ClosetItemEditModal } from '../components/ClosetItemEditModal'
import { ClosetItemVisual } from '../components/ClosetItemVisual'
import { ClosetItemOutfitActions } from '../components/ClosetItemOutfitActions'
import { MatchedOutfitsRail } from '../components/MatchedOutfitsRail'
import { MatchedOutfitsModal } from '../components/MatchedOutfitsModal'
import { useClosetStore } from '../stores/useClosetStore'
import { OutfitDetailModal } from '../../lookbook/components/OutfitDetailModal'
import {
  useArchiveWardrobeItemMutation,
  useUpdateWardrobeItemMutation,
} from '../api/wardrobeQueries'
import { useWardrobeItemQuery } from '../../../lib/catalogQueries'
import { useOutfitsQuery } from '../../lookbook/api/lookbookQueries'
import { GraphqlRequestError } from '../../../lib/graphql'

/** 옷장·플래너 → 아이템 상세. 최상위 전체 화면에 옷 사진·매칭 코디·착용 기록·분류 정보를 표시한다. 매칭 코디 전체보기와 코디 상세는 아이템 위에 열어 뒤로가면 이전 화면과 스크롤을 유지하며, 옷 수정·삭제는 별도 확인 화면에서 처리한다. */
export function ClosetDetailPage() {
  const navigate = useNavigate()
  const { date, itemId } = useParams()
  const [searchParams] = useSearchParams()
  const items = useClosetStore((state) => state.items)
  const relatedQuery = useOutfitsQuery(Boolean(itemId), { wardrobeItemIds: itemId ? [itemId] : [] })
  const outfits = relatedQuery.data ?? []
  const itemQuery = useWardrobeItemQuery(itemId)
  const pushToast = useUiStore((state) => state.pushToast)
  const updateWardrobeItem = useUpdateWardrobeItemMutation()
  const archiveWardrobeItem = useArchiveWardrobeItemMutation()
  const selectedItem = itemQuery.data
  const [isEditing, setIsEditing] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [isRecommendationOpen, setIsRecommendationOpen] = useState(false)
  /** 전체보기 목록의 표시 여부. 코디 상세를 열어도 목록을 유지해 닫으면 같은 목록으로 돌아온다. */
  const [isMatchedOutfitsOpen, setIsMatchedOutfitsOpen] = useState(false)
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null)
  const requestedBackPath = searchParams.get('from')
  const backPath =
    requestedBackPath?.startsWith('/') && !requestedBackPath.startsWith('//')
      ? requestedBackPath
      : date
        ? `/plan/${date}`
        : `/closet${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
  const backLabel = date ? '플래너 코디로 돌아가기' : '내 옷장으로 돌아가기'

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      // 코디가 열려 있으면 편집 초안과 그 위의 선택창을 아는 상세 화면에서 Escape를 처리한다.
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || selectedOutfitId) return

      if (isMatchedOutfitsOpen) {
        setIsMatchedOutfitsOpen(false)
        return
      }

      if (isEditing || isDeleteConfirmOpen || isRecommendationOpen) return

      navigate(backPath)
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    backPath,
    isDeleteConfirmOpen,
    isEditing,
    isMatchedOutfitsOpen,
    isRecommendationOpen,
    navigate,
    selectedOutfitId,
  ])

  if (itemQuery.isPending) return createPortal(<div className="fixed inset-0 z-[60] grid place-items-center bg-canvas" role="status">옷을 불러오는 중…</div>, document.body)
  if (!selectedItem) {
    const isMissing = itemQuery.error instanceof GraphqlRequestError && itemQuery.error.code === 'WARDROBE_ITEM_NOT_FOUND'
    return createPortal(
      <section className="fixed inset-0 z-[60] flex flex-col bg-canvas" role="dialog" aria-modal="true" aria-label="옷 상세 조회 오류">
        <header className="shrink-0 border-b border-line px-4 py-3 sm:px-6">
          <button type="button" onClick={() => navigate(backPath)} className="flex size-10 items-center justify-center rounded-full hover:bg-surface" aria-label={backLabel} autoFocus>
            <ChevronLeft size={22} />
          </button>
        </header>
        <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6">
          <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center">
            <h1 className="text-lg font-semibold">{isMissing ? '옷을 찾을 수 없어요' : '옷을 불러오지 못했어요'}</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              {isMissing ? '삭제된 옷이거나 현재 계정에서 볼 수 없는 옷이에요.' : '서버 연결을 확인한 뒤 다시 시도해주세요. 저장된 옷이 삭제되었다는 뜻은 아니에요.'}
            </p>
            {!isMissing && (
              <button type="button" onClick={() => void itemQuery.refetch()} disabled={itemQuery.isFetching} className="mt-5 rounded-xl bg-ink px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                {itemQuery.isFetching ? '다시 불러오는 중…' : '다시 시도'}
              </button>
            )}
          </div>
        </div>
      </section>,
      document.body,
    )
  }

  const relatedOutfits = outfits
    .filter((outfit) =>
      outfit.layers.some(
        (layer) => layer.wardrobeItemId === selectedItem.id,
      ),
    )
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime(),
    )
  const selectedOutfit = relatedOutfits.find(
    (outfit) => outfit.id === selectedOutfitId,
  )

  return createPortal(
    <section
      className="fixed inset-0 z-[60] overflow-y-auto bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={`${selectedItem.name} 상세`}
      inert={isMatchedOutfitsOpen || Boolean(selectedOutfit)}
    >
      <ClosetDetailHeader
        backLabel={backLabel}
        onBack={() => navigate(backPath)}
        onEdit={() => setIsEditing(true)}
        onDelete={() => setIsDeleteConfirmOpen(true)}
      />

      <div className="mx-auto grid max-w-5xl gap-4 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-10 lg:gap-y-5">
        <div className={`detail-image-enter flex items-center justify-center overflow-hidden rounded-xl bg-[var(--studio-photo)] lg:col-start-1 lg:row-start-1 lg:row-span-2 ${selectedItem.imageUrl ? 'aspect-[1.6] lg:aspect-[1.15]' : 'h-40 lg:h-56'}`}>
          <ClosetItemVisual item={selectedItem} />
        </div>
        <ClosetDetailSummary item={selectedItem} onRecommend={() => setIsRecommendationOpen(true)} />
        <ClosetDetailInformation key={selectedItem.id} item={selectedItem} onRecommend={() => setIsRecommendationOpen(true)} />
        <MatchedOutfitsRail
          className="lg:col-start-1 lg:row-start-3"
          items={items}
          outfits={relatedOutfits.slice(0, 5)}
          isLoading={relatedQuery.isPending}
          onOutfitClick={(outfit) => setSelectedOutfitId(outfit.id)}
          onViewAll={() => setIsMatchedOutfitsOpen(true)}
        />
      </div>

      <ClosetItemOutfitActions
        item={selectedItem}
        isRecommendationOpen={isRecommendationOpen}
        onRecommendationOpenChange={setIsRecommendationOpen}
      />

      {isMatchedOutfitsOpen && (
        <MatchedOutfitsModal
          item={selectedItem}
          items={items}
          outfits={relatedOutfits}
          onSelect={setSelectedOutfitId}
          onClose={() => setIsMatchedOutfitsOpen(false)}
        />
      )}

      {selectedOutfit && (
        <OutfitDetailModal
          outfit={selectedOutfit}
          items={items}
          onClose={() => setSelectedOutfitId(null)}
          backLabel={isMatchedOutfitsOpen ? '포함된 코디 목록으로 돌아가기' : '아이템 상세로 돌아가기'}
        />
      )}

      {isEditing && (
        <ClosetItemEditModal
          item={selectedItem}
          onClose={() => setIsEditing(false)}
          onSave={async (updates) => {
            try {
              await updateWardrobeItem.mutateAsync({
                id: selectedItem.id,
                input: updates,
              })
              setIsEditing(false)
              pushToast('옷 정보를 수정했어요.', 'success')
            } catch (error) {
              pushToast(
                error instanceof Error
                  ? error.message
                  : '옷 정보를 수정하지 못했어요.',
                'error',
              )
              throw error
            }
          }}
        />
      )}

      {isDeleteConfirmOpen && (
        <ConfirmDialog
          title="옷장에서 삭제할까요?"
          description={`${selectedItem.name} 아이템이 옷장 목록에서 사라져요.`}
          confirmLabel="옷장에서 삭제"
          isPending={archiveWardrobeItem.isPending}
          onCancel={() => setIsDeleteConfirmOpen(false)}
          onConfirm={() => {
            void archiveWardrobeItem
              .mutateAsync(selectedItem.id)
              .then(() => {
                pushToast('옷장에서 삭제했어요.', 'success')
                navigate('/closet', { replace: true })
              })
              .catch((error: unknown) => {
                pushToast(
                  error instanceof Error
                    ? error.message
                    : '옷장에서 삭제하지 못했어요.',
                  'error',
                )
              })
          }}
        />
      )}
    </section>,
    document.body,
  )
}
