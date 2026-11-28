import { useId } from 'react'
import {
  Camera,
  Images,
  ImagePlus,
  LoaderCircle,
  X,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import { useWardrobeImageDialog } from '../hooks/useWardrobeImageDialog'
import { useWardrobeImageDrop } from '../hooks/useWardrobeImageDrop'

interface WardrobeImageSourceDialogProps {
  isCapturing: boolean
  onCapture: () => void
  onChooseAlbum: () => void
  onImagesSelected: (files: File[]) => void
  onCancel: () => void
}

export function WardrobeImageSourceDialog({
  isCapturing,
  onCapture,
  onChooseAlbum,
  onImagesSelected,
  onCancel,
}: WardrobeImageSourceDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useWardrobeImageDialog(onCancel, {
    dismissible: !isCapturing,
  })
  const { isDragging, handlePaste, dropZoneHandlers } = useWardrobeImageDrop((files) => {
    if (!isCapturing) onImagesSelected(files)
  })

  return createPortal(
    <div
      className="option-picker-backdrop fixed inset-0 z-[130] flex items-center justify-center bg-ink/40 px-5 py-8 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isCapturing) onCancel()
      }}
    >
      <section
        {...dropZoneHandlers}
        onPaste={handlePaste}
        data-dragging={isDragging}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={isCapturing}
        tabIndex={-1}
        className={`option-picker-enter w-full max-w-sm overflow-hidden rounded-3xl border bg-surface shadow-2xl ${isDragging ? 'border-accent' : 'border-line'}`}
      >
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-sage">
            <ImagePlus size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-xl font-semibold">
              옷 사진 추가
            </h2>
            <p id={descriptionId} className="mt-1 text-xs leading-5 text-muted">
              사진을 끌어다 놓거나 붙여넣을 수도 있어요.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isCapturing}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-canvas text-muted transition hover:text-ink disabled:opacity-40"
            aria-label="옷 사진 추가창 닫기"
          >
            <X size={18} />
          </button>
        </header>

        <div className="grid gap-2 p-4">
          <button
            type="button"
            onClick={onCapture}
            disabled={isCapturing}
            className="flex min-h-17 items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:border-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60"
            autoFocus
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
              {isCapturing ? (
                <LoaderCircle className="animate-spin" size={20} />
              ) : (
                <Camera size={20} aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-black">
                {isCapturing ? '카메라 여는 중…' : '사진 촬영'}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-muted">
                옷 한 벌이 잘 보이게 촬영해보세요.
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onChooseAlbum}
            disabled={isCapturing}
            className="flex min-h-17 items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-left transition hover:border-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:opacity-40"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sage">
              <Images size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-black">앨범에서 선택</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted">
                여러 장을 한 번에 추가할 수 있어요.
              </span>
            </span>
          </button>
        </div>

        <div className="border-t border-line bg-canvas/60 p-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isCapturing}
            className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold transition hover:border-ink disabled:opacity-40"
          >
            취소
          </button>
        </div>
      </section>
    </div>,
    document.body,
  )
}
