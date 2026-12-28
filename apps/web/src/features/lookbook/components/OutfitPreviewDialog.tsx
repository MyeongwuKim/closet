import { AiCreditActionButton } from './AiCreditActionButton'
import { useEffect, useState, type ReactNode } from 'react'
import type { WardrobeItem } from '@closet/types'
import { BookPlus, RefreshCw, Sparkles, X } from 'lucide-react'
import { OutfitPreviewFailureIllustration } from './OutfitPreviewFailureIllustration'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { isNativeWebViewRuntime } from '../../../native-bridge'
import {
  type OutfitPreviewState,
  useOutfitComposer,
} from '../contexts/OutfitComposerContext'

const loadingMessages = [
  'AI 룩북을 만들고 있어요.',
  '생성 결과를 기다리고 있어요.',
  '완성되면 이미지를 확인할 수 있어요.',
  '창을 닫아도 생성은 계속돼요.',
]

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

  useEffect(() => {
    if (!preview.isOpen || preview.status !== 'loading') return
    const timer = window.setInterval(() => {
      setLoadingStage((current) => (current + 1) % loadingMessages.length)
    }, 2400)
    return () => window.clearInterval(timer)
  }, [preview.isOpen, preview.status])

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
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-sm flex-col overflow-hidden rounded-[1.75rem] bg-surface shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-4">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-sage text-accent">
            <Sparkles size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="outfit-preview-title" className="text-base font-semibold">
              {isLoading
                ? onRetryLoad ? '완성된 AI 룩북을 불러오고 있어요' : 'AI가 룩북을 만들고 있어요'
                : isSuccess
                  ? 'AI 룩북 미리보기'
                  : onRetryLoad ? '완성된 AI 룩북을 불러오지 못했어요' : '미리보기를 만들지 못했어요'}
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">
              선택한 옷 {selectedItems.length}개로 만든 예시 이미지
            </p>
          </div>
          <button
            type="button"
            onClick={closePreview}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas hover:text-ink"
            aria-label="AI 룩북 미리보기 닫기"
          >
            <X size={18} />
          </button>
        </header>

        <div className={`scrollbar-hidden min-h-0 flex-1 overflow-y-auto p-4 ${isSuccess ? 'flex flex-col' : ''}`}>
          {isLoading ? (
            <div className="flex min-h-[min(26rem,55dvh)] flex-col items-center justify-center overflow-hidden rounded-3xl bg-canvas px-5 py-8 text-center shadow-[inset_0_0_0_1px_#dedad1]">
              <div className="relative flex size-40 items-center justify-center">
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
                      index === loadingStage % Math.min(selectedItems.length, 5)
                        ? 'scale-110 border-accent shadow-md'
                        : 'border-line opacity-55'
                    }`}
                    key={item.id}
                  >
                    <ClosetItemVisual item={item} compact />
                  </span>
                ))}
              </div>

              <strong className="mt-8 text-base font-black">
                {onRetryLoad ? '완성된 이미지를 확인하고 있어요.' : loadingMessages[loadingStage]}
              </strong>
              {!onRetryLoad && <p className="mt-2 max-w-64 text-xs leading-5 text-muted">
                {isNativeWebViewRuntime()
                  ? '앱을 닫아도 생성은 계속돼요. 알림을 허용하면 완료 알림을 받을 수 있어요.'
                  : '다른 화면을 둘러보셔도 돼요. 룩북이 완성되면 앱에서 알려드릴게요.'}
              </p>}

              <div className="mt-6 flex gap-1.5" aria-hidden="true">
                {loadingMessages.map((message, index) => (
                  <span
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      index === loadingStage
                        ? 'w-6 bg-accent'
                        : 'w-1.5 bg-line'
                    }`}
                    key={message}
                  />
                ))}
              </div>
            </div>
          ) : isSuccess ? (
            <div className="flex min-h-0 flex-col">
              <div className="relative aspect-[2/3] min-h-0 overflow-hidden rounded-3xl bg-canvas shadow-[inset_0_0_0_1px_#dedad1]">
                <img
                  src={preview.imageUrl!}
                  alt="선택한 옷으로 생성한 AI 룩북 미리보기"
                  className="size-full object-contain"
                />
                <span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur">
                  AI 예시 이미지
                </span>
              </div>
              <p className="mt-3 shrink-0 px-1 text-center text-[11px] leading-5 whitespace-nowrap text-muted">
                AI 예시로 실제 핏·디테일은 다를 수 있어요.
              </p>
            </div>
          ) : (
            <div className="flex min-h-96 flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-canvas px-6 text-center">
              <OutfitPreviewFailureIllustration className="size-28 shrink-0" />
              <strong className="mt-5 text-base font-black">
                {onRetryLoad ? '이미지를 불러오지 못했어요' : '이미지를 완성하지 못했어요'}
              </strong>
              <p className="mt-2 text-xs leading-5 text-muted">
                {preview.errorMessage ??
                  '잠시 후 다시 만들기를 눌러주세요.'}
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
              닫고 계속 둘러보기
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
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-3 text-sm font-bold text-white"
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
  isReadOnly?: boolean
  primaryLabel?: string
  isPrimaryPending?: boolean
  creditSummary?: ReactNode
  onRetryLoad?: () => void
}

export function OutfitPreviewDialog({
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
      selectedItems={selectedItems}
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
