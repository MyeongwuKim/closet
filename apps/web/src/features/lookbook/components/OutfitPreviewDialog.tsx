import { AiCreditActionButton } from './AiCreditActionButton'
import { useEffect, useState, type ReactNode } from 'react'
import type { WardrobeItem } from '@closet/types'
import { BookPlus, RefreshCw, Sparkles, X } from 'lucide-react'
import { LookbookPhotoAccessories } from './LookbookPhotoAccessories'
import { OutfitPreviewFailureIllustration } from './OutfitPreviewFailureIllustration'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { isNativeWebViewRuntime } from '../../../native-bridge'
import {
  type OutfitPreviewState,
  useOutfitComposer,
} from '../contexts/OutfitComposerContext'

interface OutfitPreviewDialogViewProps {
  selectedItems: WardrobeItem[]
  preview: OutfitPreviewState
  generatePreview: (forceNew?: boolean) => void
  closePreview: () => void
  onPrimary: () => void
  primaryLabel?: string
  primaryAction?: 'save' | 'close'
  isPrimaryPending?: boolean
  /** 생성권 조회는 호출한 화면에서 수행하고 여기에는 잔액 안내 UI만 전달한다. */
  creditSummary?: ReactNode
  onRetryLoad?: () => void
}

export function OutfitPreviewDialogView({
  selectedItems,
  preview,
  generatePreview,
  closePreview,
  onPrimary,
  primaryLabel = '코디북에 추가',
  primaryAction = 'save',
  isPrimaryPending = false,
  creditSummary,
  onRetryLoad,
}: OutfitPreviewDialogViewProps) {
  const [loadingStage, setLoadingStage] = useState(0)

  const thumbnailCount = Math.min(selectedItems.length, 5)
  useEffect(() => {
    if (!preview.isOpen || preview.status !== 'loading' || thumbnailCount < 2) return
    const timer = window.setInterval(() => {
      setLoadingStage((current) => (current + 1) % thumbnailCount)
    }, 2400)
    return () => window.clearInterval(timer)
  }, [preview.isOpen, preview.status, thumbnailCount])

  if (!preview.isOpen) return null

  const isLoading = preview.status === 'loading'
  const isSuccess =
    preview.status === 'success' && Boolean(preview.imageUrl)

  return (
    <div
      className="classification-page-enter fixed inset-0 z-[130] flex items-center justify-center bg-ink/40 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outfit-preview-title"
      aria-busy={isLoading}
      data-ai-preview-asset-id={isSuccess ? preview.assetId ?? undefined : undefined}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePreview()
      }}
    >
      <div className="flex h-[47rem] max-h-[calc(100dvh-1.5rem)] w-full max-w-sm flex-col overflow-hidden rounded-[1.75rem] bg-surface shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <header className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-2">
          <span className="hidden size-10 items-center min-[375px]:flex justify-center rounded-2xl bg-sage text-accent">
            <Sparkles size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="outfit-preview-title" className="text-base font-semibold">
              {isLoading
                ? onRetryLoad ? '완성된 AI 룩북을 불러오고 있어요' : 'AI 룩북 생성 중'
                : isSuccess
                  ? 'AI 룩북 미리보기'
                  : onRetryLoad ? '완성된 AI 룩북을 불러오지 못했어요' : '미리보기를 만들지 못했어요'}
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">
              선택한 옷 {selectedItems.length}개
            </p>
          </div>
          <button
            type="button"
            onClick={closePreview}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas hover:text-ink"
            aria-label="AI 룩북 미리보기 닫기"
          >
            <X size={18} />
          </button>
        </header>

        <div className={`scrollbar-hidden min-h-0 flex-1 overflow-y-auto p-4 ${isSuccess ? 'flex flex-col' : ''}`}>
          {isLoading ? (
            <div className="flex min-h-full flex-col items-center justify-center rounded-3xl bg-canvas px-3 py-4 text-center shadow-[inset_0_0_0_1px_#dedad1]">
              <div className="relative flex size-[clamp(6rem,18dvh,10rem)] items-center justify-center">
                <span className="absolute inset-2 animate-spin rounded-full border border-dashed border-accent/45 [animation-duration:9s]" />
                <span className="absolute inset-7 animate-pulse rounded-full bg-sage" />
                <span className="relative flex size-16 items-center justify-center rounded-3xl bg-surface text-accent shadow-lg">
                  <Sparkles className="animate-pulse" size={28} />
                </span>
              </div>

              <div className="mt-5 flex max-w-full justify-center gap-2">
                {selectedItems.slice(0, 5).map((item, index) => (
                  <span
                    className={`flex size-12 items-center justify-center overflow-hidden rounded-xl border bg-surface p-1 transition duration-500 ${
                      index === loadingStage % thumbnailCount
                        ? 'scale-110 border-accent shadow-md'
                        : 'border-line opacity-55'
                    }`}
                    key={item.id}
                  >
                    <ClosetItemVisual item={item} compact />
                  </span>
                ))}
              </div>

              {!onRetryLoad && (
                <div className="mt-6 text-center">
                  <strong className="text-sm font-semibold">이 창은 닫아도 됩니다.</strong>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {isNativeWebViewRuntime() ? '완료 알림은 설정에서 켤 수 있습니다.' : '룩북이 완성되면 화면에 알림이 표시됩니다.'}
                  </p>
                </div>
              )}
            </div>
          ) : isSuccess ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="relative flex-1 min-h-48 overflow-hidden rounded-3xl bg-canvas shadow-[inset_0_0_0_1px_#dedad1]">
                <img
                  src={preview.imageUrl!}
                  alt="선택한 옷으로 생성한 AI 룩북 미리보기"
                  className="size-full object-contain"
                />
                <span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur">
                  AI 예시 이미지
                </span>
              </div>
              <LookbookPhotoAccessories items={selectedItems} />
              <p className="mt-3 shrink-0 px-1 text-center text-[11px] leading-5 whitespace-nowrap text-muted">
                실제 핏과 디테일은 다를 수 있어요.
              </p>
            </div>
          ) : (
            <div className="flex min-h-full flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-canvas px-4 py-4 text-center break-keep [overflow-wrap:anywhere]">
              <OutfitPreviewFailureIllustration className="size-[clamp(4rem,14dvh,7rem)] shrink-0" />
              <p className="mt-2 text-xs leading-5 text-muted">
                {preview.errorMessage ??
                  '잠시 후 다시 시도해 주세요.'}
              </p>
            </div>
          )}
        </div>

        {isLoading && !onRetryLoad && (
          <footer className="shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={closePreview}
              className="min-h-12 w-full rounded-xl bg-accent px-4 py-3 text-sm font-bold text-white"
            >
              계속 둘러보기
            </button>
          </footer>
        )}
        {!isLoading && (
          <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-line px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {(isSuccess || !onRetryLoad) && creditSummary && <div className="col-span-2">{creditSummary}</div>}
            <AiCreditActionButton
              label={!isSuccess && onRetryLoad ? '다시 불러오기' : '다시 만들기'}
              adLabel="광고 보고 다시 만들기"
              hasCreditSummary={Boolean(creditSummary)}
              requiresCredit={isSuccess || !onRetryLoad}
              onClick={!isSuccess && onRetryLoad ? onRetryLoad : () => generatePreview(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-3 text-xs font-bold"
            >
              <RefreshCw size={14} />
            </AiCreditActionButton>
            <button
              type="button"
              onClick={isSuccess ? onPrimary : closePreview}
              disabled={isSuccess && isPrimaryPending}
              className="flex items-center justify-center gap-1 rounded-xl bg-accent px-1 py-3 text-xs font-bold text-white min-[375px]:text-sm"
            >
              {isSuccess ? (
                <>
                  {primaryAction === 'close' ? (
                    <X size={15} />
                  ) : (
                    <BookPlus size={15} />
                  )}
                  {primaryAction === 'save' && isPrimaryPending
                    ? '저장 중…'
                    : primaryLabel}
                </>
              ) : (
                '닫기'
              )}
            </button>
          </footer>
        )}
      </div>
    </div>
  )
}

interface OutfitPreviewDialogProps {
  notificationItems?: WardrobeItem[]
  isReadOnly?: boolean
  primaryLabel?: string
  isPrimaryPending?: boolean
  creditSummary?: ReactNode
  onRetryLoad?: () => void
}

export function OutfitPreviewDialog({
  notificationItems,
  isReadOnly = false,
  primaryLabel,
  isPrimaryPending,
  creditSummary,
  onRetryLoad,
}: OutfitPreviewDialogProps) {
  const {
    selectedItems,
    preview,
    generatePreview,
    addPreviewToLookbook,
    closePreview,
  } = useOutfitComposer()

  return (
    <OutfitPreviewDialogView
      creditSummary={creditSummary}
      onRetryLoad={onRetryLoad}
      selectedItems={notificationItems ?? selectedItems}
      preview={preview}
      generatePreview={generatePreview}
      closePreview={closePreview}
      onPrimary={isReadOnly ? closePreview : addPreviewToLookbook}
      primaryLabel={isReadOnly ? '닫기' : primaryLabel}
      isPrimaryPending={isPrimaryPending}
      primaryAction={isReadOnly ? 'close' : 'save'}
    />
  )
}
