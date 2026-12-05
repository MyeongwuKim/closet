import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Camera, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { getAccessToken } from '../../../lib/auth'
import { WardrobeCropCanvas } from './WardrobeCropCanvas'
import { FULL_PHOTO, isFullPhoto, prepareWardrobePhoto, type PhotoCrop, type PreparedWardrobePhoto } from '../utils/wardrobePhotoCrop'

interface WardrobePhotoCropDialogProps {
  files: File[]
  onCancel: () => void
  onAnalyze: (photos: PreparedWardrobePhoto[]) => void
  onRetake?: () => void
  onDiscardShared?: () => void
  /** 전체 화면 수집함처럼 상위 화면이 이미 body 스크롤을 잠그는 경우 false로 지정한다. */
  manageBodyScroll?: boolean
}

const quietButton = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-sage disabled:opacity-45'

/** 각 사진의 자르기 범위를 보관하고, 확인을 눌렀을 때만 일괄 분석에 넘긴다. */
export function WardrobePhotoCropDialog({ files, onCancel, onAnalyze, onRetake, onDiscardShared, manageBodyScroll = true }: WardrobePhotoCropDialogProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const discardButton = useRef<HTMLButtonElement>(null)
  const discardConfirmation = useRef<HTMLDivElement>(null)
  const preparing = useRef<AbortController | null>(null)
  const session = useRef(getAccessToken())
  const [index, setIndex] = useState(0)
  const [crops, setCrops] = useState(() => files.map(() => FULL_PHOTO))
  const [isPreparing, setIsPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const crop = crops[index]

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    titleRef.current?.focus()
    return () => {
      preparing.current?.abort()
      dialog?.close()
    }
  }, [])

  useLayoutEffect(() => {
    if (!confirmDiscard) return
    const previous = discardButton.current
    discardConfirmation.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [confirmDiscard])

  useEffect(() => {
    if (!manageBodyScroll) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [manageBodyScroll])

  const updateCrop = (next: PhotoCrop) => {
    setError(null)
    setCrops((current) => current.map((value, photoIndex) => photoIndex === index ? next : value))
  }

  const analyze = async () => {
    if (preparing.current) return
    const controller = new AbortController()
    preparing.current = controller
    setIsPreparing(true)
    setError(null)
    try {
      const photos: PreparedWardrobePhoto[] = []
      for (const [photoIndex, file] of files.entries()) {
        photos.push(await prepareWardrobePhoto(file, crops[photoIndex], controller.signal))
      }
      controller.signal.throwIfAborted()
      if (session.current !== getAccessToken()) {
        onCancel()
        return
      }
      onAnalyze(photos)
    } catch {
      if (!controller.signal.aborted) setError('사진을 준비하지 못했어요. 범위를 초기화한 뒤 다시 시도해주세요.')
    } finally {
      preparing.current = null
      if (!controller.signal.aborted) setIsPreparing(false)
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-busy={isPreparing}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation() }}
      onCancel={(event) => { event.preventDefault(); if (confirmDiscard) setConfirmDiscard(false); else onCancel() }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-canvas text-ink open:flex open:flex-col">
      <header inert={confirmDiscard} className="shrink-0 border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto grid min-h-15 max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-6">
          <button type="button" className={`${quietButton} justify-self-start`} onClick={onCancel}>취소</button>
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-base font-bold tracking-tight outline-none sm:text-lg">사진 자르기</h2>
          <button type="button" className={`${quietButton} justify-self-end`} disabled={isPreparing || isFullPhoto(crop)} onClick={() => updateCrop(FULL_PHOTO)}>
            <RotateCcw size={16} aria-hidden="true" /> 초기화
          </button>
        </div>
      </header>

      <div inert={confirmDiscard} className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex min-h-0 flex-1 flex-col" inert={isPreparing}>
          <WardrobeCropCanvas key={index} file={files[index]} crop={crop} onChange={updateCrop} />
        </div>
        {files.length > 1 && (
          <div className="mt-2 flex shrink-0 items-center justify-center gap-2 border-t border-line pt-2" aria-label="편집할 사진 선택">
            <button type="button" className={quietButton} disabled={index === 0 || isPreparing} aria-label="이전 사진" onClick={() => setIndex(index - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
            <span aria-live="polite" className="min-w-20 text-center text-sm font-semibold tabular-nums">{index + 1} / {files.length}</span>
            <button type="button" className={quietButton} disabled={index === files.length - 1 || isPreparing} aria-label="다음 사진" onClick={() => setIndex(index + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        )}
        {error && <p role="alert" className="shrink-0 py-2 text-sm text-danger">{error}</p>}
      </div>

      <footer inert={confirmDiscard} className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-5xl gap-3 px-4 py-3 sm:justify-end sm:px-6">
          {onDiscardShared && <button ref={discardButton} type="button" className={quietButton} disabled={isPreparing} onClick={() => setConfirmDiscard(true)}>공유 원본 지우기</button>}
          {onRetake && <button type="button" className={`${quietButton} border border-line`} disabled={isPreparing} onClick={onRetake}><Camera size={17} aria-hidden="true" /> 다시 촬영</button>}
          <button type="button" disabled={isPreparing} onClick={() => void analyze()}
            className="min-h-12 flex-1 rounded-xl bg-accent px-6 text-sm font-bold text-white hover:bg-accent/90 disabled:opacity-60 sm:flex-none">
            {isPreparing ? '사진 준비 중…' : '이대로 분석'}
          </button>
        </div>
      </footer>
      {confirmDiscard && onDiscardShared && <div ref={discardConfirmation}><ConfirmDialog
        title="공유 사진을 지울까요?"
        description={`웨어룸에 공유해 둔 원본 사진 ${files.length}장을 지워요. 아직 옷장에 저장되지 않았어요.`}
        confirmLabel="공유 원본 지우기"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={onDiscardShared}
      /></div>}
    </dialog>
  )
}
