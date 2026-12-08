import { Check, ChevronLeft, Image, ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { getAccessToken } from '../../../lib/auth'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { useUiStore } from '../../../stores/useUiStore'
import { WardrobePhotoCropDialog } from '../components/WardrobePhotoCropDialog'
import { useSharedWardrobePhotoInbox } from '../hooks/useSharedWardrobePhotoInbox'
import { useWardrobeImageAnalysis } from '../hooks/useWardrobeImageAnalysis'
import { readSharedWardrobePhotoFiles } from '../utils/sharedWardrobePhotoInbox'
import { finalizeSharedPhotos, flushFinalizedSharedPhotos, isSharedPhotoAvailable, type SharedWardrobePhotoReceipt } from '../utils/sharedWardrobePhotoReceipt'
import { type PreparedWardrobePhoto } from '../utils/wardrobePhotoCrop'
import { isNativeWebViewRuntime, type NativeSharedWardrobePhotoSummary } from '../../../native-bridge'

const quietButton = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-sage focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40'

interface PhotoChoiceProps {
  photo: NativeSharedWardrobePhotoSummary
  index: number
  thumbnail?: string
  selected: boolean
  disabled: boolean
  onToggle: () => void
}

/** 사진의 표시와 체크 영역을 하나로 묶고 체크 상태를 키보드와 보조 기술에 노출한다. */
function PhotoChoice({ photo, index, thumbnail, selected, disabled, onToggle }: PhotoChoiceProps) {
  const label = `사진 ${index + 1}`
  const accessibleLabel = /^shared-[a-f\d-]{36}\.[a-z]+$/i.test(photo.fileName) ? label : photo.fileName
  return (
    <label className={`group relative block min-w-0 overflow-hidden rounded-xl ring-1 ring-inset focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${selected ? 'ring-2 ring-accent' : 'ring-line'} ${disabled ? 'cursor-default opacity-65' : 'cursor-pointer'}`}>
      <input type="checkbox" aria-label={accessibleLabel} checked={selected} disabled={disabled} onChange={onToggle} className="sr-only" />
      <span className="relative grid aspect-[4/5] w-full place-items-center overflow-hidden bg-[#f0f1eb]">
        {thumbnail
          ? <img src={thumbnail} alt="" className="size-full object-contain" loading="lazy" />
          : <Image size={28} strokeWidth={1.4} aria-hidden="true" className="text-muted" />}
        <span aria-hidden="true" className={`absolute top-2 right-2 grid size-6 place-items-center rounded-full border ${selected ? 'border-accent bg-accent text-white' : 'border-line bg-surface text-muted'}`}>
          {selected && <Check size={15} strokeWidth={2.7} />}
        </span>
      </span>
      <span className="block truncate border-t border-line bg-surface px-2.5 py-2 text-xs font-medium text-ink" >{label}</span>
    </label>
  )
}

type CropBatch = { files: File[]; receipt: SharedWardrobePhotoReceipt }

/**
 * 기기에 남은 공유 사진을 선택해 기존 사진 자르기·등록 흐름으로 보낸다.
 * 목록 진입만으로 원본을 분석하지 않으며, 삭제 확인 또는 옷장 저장 성공 때에만 네이티브 원본을 정리한다.
 */
export function SharedWardrobePhotoInboxPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  params.delete('sharedPhotos')
  const backQuery = params.toString()
  const backPath = `/closet${backQuery ? `?${backQuery}` : ''}`
  const inbox = useSharedWardrobePhotoInbox({ enabled: true, allowLegacyRead: true, previewLimit: 40 })
  const analyzeImages = useWardrobeImageAnalysis((state) => state.analyzeImages)
  const analyzingCount = useWardrobeImageAnalysis((state) => state.analyzingCount)
  const failureDialogOpen = useWardrobeImageAnalysis((state) => state.isFailureDialogOpen)
  const hasRegistration = useUiStore((state) => state.classificationQueue.length > 0)
  const pushToast = useUiStore((state) => state.pushToast)
  const operationBlocked = analyzingCount > 0 || hasRegistration || failureDialogOpen

  const dialog = useRef<HTMLElement>(null)
  const confirmation = useRef<HTMLDivElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const analyzeButton = useRef<HTMLButtonElement>(null)
  const operation = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const [screenToken, setScreenToken] = useState(inbox.token)
  const [selection, setSelection] = useState<{ token: string | null; ids: string[] } | null>(null)
  const [crop, setCrop] = useState<CropBatch | null>(null)
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null)
  const [busy, setBusy] = useState<'reading' | 'deleting' | null>(null)
  const [operationError, setOperationError] = useState<string | null>(null)
  const [retryDelete, setRetryDelete] = useState(false)

  // 계정 전환 뒤에는 이전 계정의 삭제 확인이나 자르기 결과를 사용할 수 없다.
  if (screenToken !== inbox.token) {
    setScreenToken(inbox.token)
    setSelection(null)
    setCrop(null)
    setDeleteIds(null)
    setBusy(null)
    setOperationError(null)
    setRetryDelete(false)
  }
  // 첫 목록을 한 번만 전부 선택한다. 새로운 공유 사진과 사용자가 해제한 사진은 자동으로 선택하지 않는다.
  if ((!selection || selection.token !== inbox.token) && !inbox.isLoading && (inbox.photos.length > 0 || !inbox.error)) {
    setSelection({ token: inbox.token, ids: inbox.photos.map((photo) => photo.shareId) })
  }
  const selected = new Set(selection?.token === inbox.token ? selection?.ids : [])
  const selectedIds = inbox.photos.filter((photo) => selected.has(photo.shareId)).map((photo) => photo.shareId)
  const allSelected = inbox.photos.length > 0 && inbox.photos.length === selectedIds.length
  const currentCrop = crop?.receipt.accessToken === inbox.token ? crop : null

  useLayoutEffect(() => {
    mounted.current = true
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      mounted.current = false
      operation.current?.abort()
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  // 이미 진행 중인 전역 등록 확인창이 열리면 그 창의 포커스를 막지 않는다.
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    const wasInert = root?.inert ?? false
    if (root && !hasRegistration) root.inert = true
    if (!hasRegistration) dialog.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { if (root) root.inert = wasInert }
  }, [hasRegistration])

  useLayoutEffect(() => {
    if (!deleteIds) return
    const previous = deleteButton.current
    confirmation.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [deleteIds])

  // 로그인 전환 중 들어오는 원본 응답과 편집 결과를 폐기한다.
  useEffect(() => () => { operation.current?.abort() }, [inbox.token])

  const toggle = (id: string) => {
    const ids = new Set(selectedIds)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    setSelection({ token: inbox.token, ids: [...ids] })
  }

  const goBack = () => {
    // WebView에서는 방문 기록 이동에 의존하지 않고 옷장 경로로 직접 복귀한다.
    if (!isNativeWebViewRuntime() && (location.state as { fromCloset?: boolean } | null)?.fromCloset) navigate(-1)
    else navigate(backPath, { replace: true })
  }

  const closeInbox = () => {
    if (busy === 'deleting') return
    operation.current?.abort()
    goBack()
  }

  const closeCrop = () => {
    setCrop(null)
    requestAnimationFrame(() => { if (analyzeButton.current?.isConnected) analyzeButton.current.focus() })
  }

  const readSelected = async () => {
    const token = inbox.token
    if (!token || token !== getAccessToken() || !selectedIds.length || operationBlocked || busy || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    setBusy('reading')
    setOperationError(null)
    setRetryDelete(false)
    const selectedAtStart = [...selectedIds]
    try {
      // 신버전은 고른 원본 ID만 전달하고, 구버전 수집함은 이미 사용자가 요청해 읽은 File을 재사용한다.
      const read = inbox.legacyFiles
        ? { entries: selectedAtStart.flatMap((id) => {
          const file = inbox.legacyFiles?.get(id)
          const summary = inbox.photos.find((photo) => photo.shareId === id)
          return file && summary ? [{ summary, file }] : []
        }), skippedCount: 0 }
        : await readSharedWardrobePhotoFiles(token, controller.signal, selectedAtStart)
      if (controller.signal.aborted || token !== getAccessToken() || !mounted.current) return
      if (!read.entries.length) {
        setOperationError('선택한 사진을 읽지 못했어요. 다시 시도해주세요.')
        return
      }
      if (read.entries.length < selectedAtStart.length || read.skippedCount) pushToast('일부 사진을 읽지 못했어요. 읽지 못한 원본은 수집함에 남겨뒀어요.', 'info')
      setCrop({
        files: read.entries.map((entry) => entry.file),
        receipt: { accessToken: token, ids: read.entries.map((entry) => entry.summary.shareId) },
      })
    } catch {
      if (!controller.signal.aborted && token === getAccessToken() && mounted.current) setOperationError('선택한 사진을 읽지 못했어요. 다시 시도해주세요.')
    } finally {
      if (operation.current === controller) {
        operation.current = null
        if (mounted.current) setBusy(null)
      }
    }
  }

  const analyzePrepared = (photos: PreparedWardrobePhoto[]) => {
    const receipt = currentCrop?.receipt
    if (!receipt || receipt.accessToken !== getAccessToken() || receipt.ids.length !== photos.length) {
      closeCrop()
      setOperationError('사진을 준비하지 못했어요. 다시 선택해주세요.')
      return
    }
    const { analyzingCount: currentCount, isFailureDialogOpen: currentFailure } = useWardrobeImageAnalysis.getState()
    if (currentCount || currentFailure || useUiStore.getState().classificationQueue.length) {
      closeCrop()
      setOperationError('진행 중인 옷 등록을 마친 뒤 다시 분석해주세요.')
      return
    }
    const prepared = photos.flatMap((photo, index) => {
      const id = receipt.ids[index]
      return isSharedPhotoAvailable(receipt.accessToken, id)
        ? [{ ...photo, sharedPhoto: { accessToken: receipt.accessToken, id } }]
        : []
    })
    if (!analyzeImages(prepared)) return
    goBack()
  }

  /** 삭제 확인에서 고정한 사진만 정리한다. 실패한 정리 ID는 기존 receipt의 재시도 경로에 유지한다. */
  const removePhotos = async (ids: string[]) => {
    const token = inbox.token
    if (!token || token !== getAccessToken() || busy === 'deleting') return
    const available = ids.filter((id) => isSharedPhotoAvailable(token, id))
    if (!available.length) { setDeleteIds(null); return }
    setBusy('deleting')
    setOperationError(null)
    setRetryDelete(false)
    let deleted = false
    try {
      await finalizeSharedPhotos(available.map((id) => ({ accessToken: token, id })))
      deleted = true
    } catch {
      if (token === getAccessToken() && mounted.current) {
        setOperationError('공유 원본을 지우지 못했어요. 다음에 다시 정리할 수 있어요.')
        setRetryDelete(true)
      }
    } finally {
      if (mounted.current && token === getAccessToken()) {
        setDeleteIds(null)
        setCrop(null)
        setBusy(null)
        if (deleted) inbox.refresh()
      }
    }
  }

  const retry = async () => {
    const token = inbox.token
    if (retryDelete && token) {
      setBusy('deleting')
      try {
        await flushFinalizedSharedPhotos(token)
      } catch {
        if (mounted.current && token === getAccessToken()) setOperationError('공유 원본을 아직 지우지 못했어요. 다시 시도해주세요.')
        return
      } finally {
        if (mounted.current && token === getAccessToken()) setBusy(null)
      }
      if (!mounted.current || token !== getAccessToken()) return
      setRetryDelete(false)
    }
    setOperationError(null)
    inbox.refresh()
  }

  return createPortal(
    <>
      <section ref={dialog} role="dialog" aria-modal="true" aria-label="담아둔 사진" inert={hasRegistration}
        className="fixed inset-0 z-[60] flex h-dvh flex-col overflow-hidden bg-canvas text-ink"
        onKeyDown={(event) => {
          if (deleteIds || currentCrop || hasRegistration) return
          if (event.key === 'Escape') { event.stopPropagation(); closeInbox(); return }
          trapDialogFocus(event, dialog.current)
        }}>
        <header inert={Boolean(deleteIds || currentCrop)} className="shrink-0 border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-16 w-full max-w-3xl items-center gap-2 px-3 sm:px-6">
            <button type="button" aria-label="수집함 닫기" disabled={busy === 'deleting'} onClick={closeInbox} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-sage focus-visible:outline-2 focus-visible:outline-accent">
              <ChevronLeft size={23} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <h1 className="min-w-0 flex-1 text-lg font-bold tracking-tight">담아둔 사진</h1>
            <button type="button" className={quietButton} disabled={!inbox.photos.length || Boolean(busy)} onClick={() => setSelection({ token: inbox.token, ids: allSelected ? [] : inbox.photos.map((photo) => photo.shareId) })}>
              {allSelected ? '전체 해제' : '전체 선택'}
            </button>
          </div>
        </header>
        <main inert={Boolean(deleteIds || currentCrop)} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 sm:py-6">
            <div className="mb-5">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">아직 옷장에 등록하지 않은 사진{inbox.photos.length || (!inbox.isLoading && !inbox.error && inbox.supported) ? ` ${inbox.photos.length}장` : ''}</h2>
              <p className="mt-1.5 text-sm leading-6 text-muted">사진을 선택하고 분석한 뒤 옷장에 등록하세요.</p>
            </div>
            {(inbox.error || operationError) && <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
              <p className="min-w-0 flex-1 text-sm leading-6 text-danger">{operationError ?? inbox.error}</p>
              <button type="button" className={quietButton} disabled={inbox.isLoading || Boolean(busy)} onClick={() => void retry()}>다시 시도</button>
            </div>}
            {operationBlocked && <p role="status" className="mb-4 text-sm leading-6 text-muted">진행 중인 옷 등록을 마친 뒤 사진을 분석해주세요.</p>}
            {inbox.isLoading && !inbox.photos.length
              ? <div role="status" className="py-12 text-center text-sm text-muted">담아둔 사진을 불러오고 있어요.</div>
              : inbox.photos.length > 0
                ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
                  {inbox.photos.map((photo, index) => <PhotoChoice key={photo.shareId} photo={photo} index={index} thumbnail={inbox.thumbnails[photo.shareId]} selected={selected.has(photo.shareId)} disabled={Boolean(busy)} onToggle={() => toggle(photo.shareId)} />)}
                </div>
                : !inbox.error && <div className="grid justify-items-center py-14 text-center">
                  <ImagePlus size={32} strokeWidth={1.5} aria-hidden="true" className="text-accent" />
                  <h3 className="mt-4 text-lg font-bold">{inbox.supported ? '담아둔 사진이 없어요' : '공유 수집함을 사용할 수 없어요'}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-muted">{inbox.supported ? '다른 앱에서 이미지나 스크린샷을 공유하면 여기에 사진을 담을 수 있어요.' : '웨어룸 앱에서 공유 수집함을 확인해주세요.'}</p>
                  <button type="button" onClick={closeInbox} className="mt-5 min-h-11 rounded-xl border border-line bg-surface px-5 text-sm font-bold text-accent">내 옷장 보기</button>
                </div>}
          </div>
        </main>
        <footer inert={Boolean(deleteIds || currentCrop)} className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
            <p className="mb-2 text-sm font-semibold tabular-nums" aria-live="polite">선택한 사진 {selectedIds.length}장</p>
            <div className="grid grid-cols-[minmax(88px,0.34fr)_1fr] gap-3">
              <button ref={deleteButton} type="button" disabled={!selectedIds.length || Boolean(busy) || operationBlocked} onClick={() => setDeleteIds([...selectedIds])}
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-line px-4 text-sm font-bold text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40">
                <Trash2 size={17} aria-hidden="true" /> 삭제
              </button>
              <button ref={analyzeButton} type="button" disabled={!selectedIds.length || Boolean(busy) || operationBlocked} onClick={() => void readSelected()}
                className="min-h-12 rounded-xl bg-accent px-4 text-sm font-bold text-white hover:bg-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40">
                {busy === 'reading' ? '사진 불러오는 중…' : `${selectedIds.length}장 분석하기`}
              </button>
            </div>
          </div>
        </footer>
        {deleteIds && <div ref={confirmation} onKeyDown={(event) => {
          if (event.key === 'Escape' && busy !== 'deleting') { event.stopPropagation(); setDeleteIds(null); return }
          trapDialogFocus(event, confirmation.current)
        }}>
          <ConfirmDialog title="공유 사진을 지울까요?" description={`웨어룸에 담아둔 원본 사진 ${deleteIds.length}장을 지워요. 이미 옷장에 등록한 옷은 삭제하지 않아요.`}
            confirmLabel="공유 원본 지우기" isPending={busy === 'deleting'} onConfirm={() => void removePhotos(deleteIds)} onCancel={() => setDeleteIds(null)} />
        </div>}
      </section>
      {currentCrop && <WardrobePhotoCropDialog manageBodyScroll={false} files={currentCrop.files} onCancel={closeCrop} onAnalyze={analyzePrepared}
        onDiscardShared={() => { const ids = currentCrop.receipt.ids; setCrop(null); void removePhotos(ids) }} />}
    </>, document.body,
  )
}
