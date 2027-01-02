import { AiCreditActionButton } from './AiCreditActionButton'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { OutfitPreview, Season, WardrobeItem } from '@closet/types'
import {
  CalendarPlus,
  ImagePlus,
  Save,
  Sparkles,
  X,
} from 'lucide-react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import {
  getOutfitStyleLabel,
  outfitStyleOptions,
} from '../../../constants/styleOptions'
import { formatSeasonLabels } from '../../../constants/seasons'
import { SeasonMultiSelect } from '../../../components/SeasonMultiSelect'
import { useUiStore } from '../../../stores/useUiStore'
import { getAccessToken } from '../../../lib/auth'
import {
  useCreateOutfitMutation,
  useDeleteOutfitMutation,
  useGenerateOutfitPreviewMutation,
  useOutfitPreviewAssetQuery,
  useUpdateOutfitMutation,
  type CreateOutfitVariables,
} from '../api/lookbookQueries'
import type { OutfitPreviewState } from '../contexts/OutfitComposerContext'
import { useLookbookStore } from '../stores/useLookbookStore'
import type { SavedOutfit } from '../types'
import {
  findDuplicateOutfit,
  getOutfitCompletionMessage,
} from '../utils/outfitComposition'
import { OutfitSlotEditor } from './OutfitSlotEditor'
import { SavedOutfitReadView } from './SavedOutfitReadView'
import { WardrobeItemQuickViewModal } from '../../closet/components/WardrobeItemQuickViewModal'
import { OutfitReadView } from './OutfitReadView'
import { OutfitEditLeaveDialog } from './OutfitEditLeaveDialog'
import { OutfitDetailHeader } from './OutfitDetailHeader'
import { OutfitPreviewDialogView } from './OutfitPreviewDialog'
import { PreviewCreditSummary } from './PreviewCreditSummary'
import { OutfitStyleSelector } from './OutfitStyleSelector'
import { SavedOutfitPreviewDialog } from './SavedOutfitPreviewDialog'
import { useWardrobeItemsQuery } from '../../closet/api/wardrobeQueries'
import { useClosetStore } from '../../closet/stores/useClosetStore'
import { PlannerOutfitAssignmentDialog } from '../../plan/components/PlannerOutfitAssignmentDialog'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import type { OutfitWearSummary } from '../utils/outfitWearSummary'
import { getOutfitPreviewCompositionKey } from '../utils/outfitPreviewCache'
import { getPreviewItemsById, getSavedOutfitItems } from '../utils/savedOutfitItems'

interface OutfitDetailModalProps {
  outfit: SavedOutfit
  /** 완료 알림이 지정한 자산과 생성 당시 조합. 미리보기를 닫으면 이 링크 정보만 지운다. */
  completedPreview?: { assetId: string; itemIds: string[]; compositionKey: string; onClose: () => void }
  items: WardrobeItem[]
  onClose: () => void
  onCreatedVariation?: (outfit: SavedOutfit) => void
  backLabel?: string
  wearSummary?: OutfitWearSummary
  readOnly?: boolean
  /** 읽기 전용에서도 코디북의 저장 코디 상세 구성을 표시한다. */
  showSavedReadView?: boolean
  isReadOnlyBusy?: boolean
  readDetails?: ReactNode
  readComposition?: ReactNode
  readActions?: ReactNode
  /** 화보 위에서 상세를 열 때 뒤쪽 보기로 초점이 빠져나가지 않도록 한다. */
  trapFocus?: boolean
}

function createPreviewState(): OutfitPreviewState {
  return {
    isOpen: false,
    status: 'idle',
    imageUrl: null,
    imageBase64: null,
    assetId: null,
    compositionKey: null,
    mimeType: null,
    model: null,
    errorMessage: null,
  }
}

/** 저장된 코디는 보기로 열고, 수정 모드의 초안만 저장한다. 취소하면 저장된 구성·정보를 복원하며 삭제된 옷의 기록과 AI 생성 제한은 유지한다. */
export function OutfitDetailModal({
  outfit,
  completedPreview,
  items,
  onClose,
  onCreatedVariation,
  backLabel = '코디북으로 돌아가기',
  wearSummary,
  readOnly = false,
  showSavedReadView = false,
  isReadOnlyBusy = false,
  readDetails,
  readComposition,
  readActions,
  trapFocus = false,
}: OutfitDetailModalProps) {
  const catalog = useWardrobeItemsQuery()
  useEffect(() => {
    if (catalog.data) useClosetStore.getState().mergeItems(catalog.data)
  }, [catalog.data])
  const outfits = useLookbookStore((state) => state.outfits)
  const addOutfit = useLookbookStore((state) => state.addOutfit)
  const removeOutfit = useLookbookStore((state) => state.removeOutfit)
  const pushToast = useUiStore((state) => state.pushToast)
  const updateOutfit = useUpdateOutfitMutation()
  const createOutfit = useCreateOutfitMutation()
  const savingRef = useRef(false)
  const deleteOutfit = useDeleteOutfitMutation()
  const [draftItems, setDraftItems] = useState(() =>
    getSavedOutfitItems(outfit, items),
  )
  const [draftName, setDraftName] = useState(outfit.name)
  const [draftStyle, setDraftStyle] = useState(outfit.style)
  const [draftSeasons, setDraftSeasons] = useState<Season[]>(outfit.seasons)
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const [cancelRequested, setCancelRequested] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  // 읽기 화면에서 선택한 옷의 간단 상세를 열고 닫을 때 원래 행으로 초점을 돌린다.
  const [viewedItem, setViewedItem] = useState<WardrobeItem | null>(null)
  const itemDetailTrigger = useRef<HTMLButtonElement>(null)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [saveChoice, setSaveChoice] = useState<{ previewImage?: OutfitPreview } | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [isPlannerAssignmentOpen, setIsPlannerAssignmentOpen] = useState(false)
  const plannerAssignmentButton = useRef<HTMLButtonElement>(null)
  const [draftPreview, setDraftPreview] = useState(createPreviewState)
  const completedAsset = useOutfitPreviewAssetQuery(completedPreview?.assetId)
  const outfitCompletionMessage = getOutfitCompletionMessage(draftItems)
  const activeItems = items.filter((item) => !item.archivedAt)
  const hasArchivedItems = draftItems.some((item) => item.archivedAt)
  const canAssignToPlanner = draftItems.length > 0 && draftItems.length === outfit.layers.length && !hasArchivedItems
  const archivedItemMessage = hasArchivedItems ? '새로 저장하거나 생성하려면 삭제된 옷을 교체해주세요.' : undefined

  const styleOptions = useMemo(() => {
    const defaultValues = new Set<string>(
      outfitStyleOptions.map((option) => option.value),
    )
    const customStyles = [...new Set(outfits.map((saved) => saved.style))]
      .filter((style) => !defaultValues.has(style))
      .map((style) => ({ label: style, value: style }))
    return [...outfitStyleOptions, ...customStyles]
  }, [outfits])
  const originalItemIds = outfit.layers
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((layer) => layer.wardrobeItemId)
  const draftItemIds = draftItems.map((item) => item.id)
  const originalItems = getSavedOutfitItems(outfit, items)
  const generateOutfitPreview = useGenerateOutfitPreviewMutation(readOnly || outfitCompletionMessage ? undefined : { selectedItemIds: draftItemIds, style: draftStyle })
  const currentPreviewKey = getOutfitPreviewCompositionKey(draftItemIds, draftStyle)
  const previewKeyRef = useRef<string | null>(currentPreviewKey)
  useEffect(() => {
    previewKeyRef.current = currentPreviewKey
    return () => { if (previewKeyRef.current === currentPreviewKey) previewKeyRef.current = null }
  }, [currentPreviewKey])
  const hasRestorablePreview = Boolean(generateOutfitPreview.completedPreview || generateOutfitPreview.hasCompletedPreview || generateOutfitPreview.isCompletedLookupError)
  const hasCurrentDraftPreview = draftPreview.status === 'success' && draftPreview.compositionKey === currentPreviewKey && Boolean(draftPreview.imageUrl)
  const duplicateOutfit = findDuplicateOutfit(
    outfits,
    draftItemIds,
    outfit.id,
  )
  const itemsChanged =
    originalItemIds.length !== draftItemIds.length ||
    originalItemIds.some((itemId, index) => itemId !== draftItemIds[index] ||
      originalItems[index]?.category !== draftItems[index]?.category ||
      Boolean(originalItems[index]?.isBaseLayer) !== Boolean(draftItems[index]?.isBaseLayer))
  const isPreviewInProgress = draftPreview.status === 'loading' && draftPreview.compositionKey === currentPreviewKey
  const hasViewablePreview = hasRestorablePreview || hasCurrentDraftPreview || Boolean(outfit.previewImageUrl && !itemsChanged)
  const requiresPreviewCredit = !isPreviewInProgress && !hasViewablePreview && !generateOutfitPreview.willResume
  const originalItemIdSet = new Set(originalItemIds)
  const itemSetChanged =
    originalItemIds.length !== draftItemIds.length ||
    draftItemIds.some((itemId) => !originalItemIdSet.has(itemId))
  const infoChanged =
    draftName.trim() !== outfit.name ||
    draftStyle !== outfit.style ||
    draftSeasons.length !== outfit.seasons.length ||
    draftSeasons.some((season) => !outfit.seasons.includes(season))
  const isDirty = itemsChanged || infoChanged
  const isSaving = updateOutfit.isPending || createOutfit.isPending
  // 알림에서 열 때는 이전에 저장된 이미지나 최신 조합 조회 결과 대신 알림의 자산을 사용한다.
  const activePreview: OutfitPreviewState = completedPreview ? {
    ...createPreviewState(),
    isOpen: true,
    status: completedAsset.data ? 'success' : completedAsset.isError ? 'error' : 'loading',
    imageUrl: completedAsset.data?.imageUrl ?? null,
    assetId: completedAsset.data?.assetId ?? null,
    mimeType: completedAsset.data?.mimeType ?? null,
    model: completedAsset.data?.model ?? null,
    compositionKey: completedPreview.compositionKey,
    errorMessage: completedAsset.error?.message ?? null,
  } : draftPreview
  const canSaveCompletedPreview = !completedPreview ||
    (currentPreviewKey === completedPreview.compositionKey && !itemsChanged && draftStyle === outfit.style && !hasArchivedItems)

  const closeDraftPreview = () => {
    completedPreview?.onClose()
    setIsPreviewOpen(false)
    setDraftPreview((current) => ({ ...current, isOpen: false }))
  }

  /** 서버에 저장하지 않은 구성·정보·미리보기를 버리고 보기로 돌아간다. */
  const cancelEdit = () => {
    if (isSaving) return
    setCancelRequested(false)
    setDraftItems(getSavedOutfitItems(outfit, items))
    setDraftName(outfit.name)
    setDraftStyle(outfit.style)
    setDraftSeasons(outfit.seasons)
    setDraftPreview(createPreviewState())
    setIsInfoOpen(false)
    setIsEditing(false)
  }

  const detailRef = useRef<HTMLElement>(null)
  const requestCancel = () => isDirty ? setCancelRequested(true) : cancelEdit()
  // 옷을 뺀 직후에는 초점이 body로 옮겨갈 수 있다. 상위 선택창이 Escape를 먼저 처리하게 두고 상세가 맨 앞일 때만 닫는다.
  const handleEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat || isSaving) return
    const dialogs = document.querySelectorAll('[aria-modal="true"]:is([role="dialog"],[role="alertdialog"])')
    if (dialogs.item(dialogs.length - 1) !== detailRef.current) return
    event.preventDefault()
    if (isEditing) requestCancel()
    else onClose()
  })
  useEffect(() => {
    if (readOnly) return
    const listen = (event: KeyboardEvent) => handleEscape(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [readOnly])

  const saveChanges = async (destination: 'existing' | 'new', previewImage?: OutfitPreview) => {
    if (savingRef.current) return false
    if (archivedItemMessage) {
      pushToast(archivedItemMessage, 'error')
      return
    }
    if (outfitCompletionMessage) {
      pushToast(outfitCompletionMessage, 'error')
      return
    }
    if (duplicateOutfit) {
      pushToast(
        `같은 옷 조합이 이미 '${duplicateOutfit.name}' 코디로 저장되어 있어요.`,
        'error',
      )
      return
    }

    const token = getAccessToken()
    savingRef.current = true
    try {
      if (getAccessToken() !== token) return false

      const saveInput: CreateOutfitVariables = {
        name: draftName,
        style: draftStyle,
        seasons: draftSeasons,
        items: draftItems.map((item, order) => ({
          wardrobeItemId: item.id,
          layerOrder: order,
          isBaseLayer: item.isBaseLayer,
          slot: item.category === 'outer' || item.category === 'midlayer' ? item.category : undefined,
        })),
        previewImage,
      }

      if (destination === 'new') {
        const suffix = ' (새 코디)'
        const name = draftName.trim() === outfit.name ? `${outfit.name.slice(0, 40 - suffix.length)}${suffix}` : draftName
        const created = await createOutfit.mutateAsync({ ...saveInput, name })
        if (getAccessToken() !== token) return false
        addOutfit(created)
        pushToast('새 코디로 저장했어요.', 'success')
        if (onCreatedVariation) onCreatedVariation(created)
        else onClose()
        return true
      }

      const updated = await updateOutfit.mutateAsync({ id: outfit.id, ...saveInput })
      if (getAccessToken() !== token) return false
      addOutfit(updated)
      setDraftItems(getSavedOutfitItems(updated, items))
      setDraftName(updated.name)
      setDraftStyle(updated.style)
      setDraftSeasons(updated.seasons)
      pushToast(
        previewImage
          ? '코디 수정 내용과 새 AI 룩북을 저장했어요.'
          : itemsChanged && outfit.previewImageUrl
          ? '코디를 수정하고 기존 AI 룩북 연결을 해제했어요.'
          : itemsChanged ? '코디를 수정했어요.' : '코디 정보를 수정했어요.',
        'success',
      )
      return true
    } catch (error) {
      if (getAccessToken() !== token) return false
      pushToast(
        error instanceof Error ? error.message : '코디를 저장하지 못했어요.',
        'error',
      )
      return false
    } finally {
      savingRef.current = false
    }
  }

  const finishSave = async (destination: 'new' | 'existing', previewImage?: OutfitPreview) => {
    if (await saveChanges(destination, previewImage)) {
      completedPreview?.onClose()
      setSaveChoice(null)
      setDraftPreview(createPreviewState())
      setIsEditing(false)
    }
  }

  const requestSave = (previewImage?: OutfitPreview) => {
    if (itemSetChanged) setSaveChoice({ previewImage })
    else void finishSave('existing', previewImage)
  }

  const createDraftPreview = (forceNew = false) => {
    if (outfitCompletionMessage) {
      pushToast(outfitCompletionMessage, 'error')
      return
    }
    if (isPreviewInProgress) return
    // 같은 작업이 진행 중이면 새 요청을 접수하지 않고 기존 작업을 끝까지 조회한다.
    const resumeExisting = generateOutfitPreview.canResumeExisting
    const restoreCompleted = !forceNew && !resumeExisting && hasRestorablePreview
    if (archivedItemMessage && !restoreCompleted && !generateOutfitPreview.willResume) {
      pushToast(archivedItemMessage, 'error')
      return
    }
    if (!restoreCompleted && !resumeExisting && duplicateOutfit) {
      pushToast(
        `같은 옷 조합이 이미 '${duplicateOutfit.name}' 코디로 저장되어 있어요.`,
        'error',
      )
      return
    }
    completedPreview?.onClose()
    setDraftPreview({
      isOpen: true,
      status: 'loading',
      imageUrl: null,
      imageBase64: null,
      assetId: null,
      compositionKey: currentPreviewKey,
      mimeType: null,
      model: null,
      errorMessage: null,
    })
    const requestedPreviewKey = currentPreviewKey

    const resultRequest = resumeExisting
      ? generateOutfitPreview.resumeExistingAsync()
      : restoreCompleted
        ? generateOutfitPreview.completedPreview
          ? Promise.resolve(generateOutfitPreview.completedPreview)
          : generateOutfitPreview.restoreCompletedAsync()
        : generateOutfitPreview.mutateAsync({
          selectedItemIds: draftItemIds,
          style: draftStyle,
          sourceOutfitId: !itemsChanged && draftStyle === outfit.style ? outfit.id : undefined,
        })
    void resultRequest
      .then((result) => {
        if (previewKeyRef.current !== requestedPreviewKey) return
        setDraftPreview((current) => ({
          ...current,
          status: 'success',
          imageUrl: result.imageUrl ?? `data:${result.mimeType};base64,${result.imageBase64}`,
          imageBase64: result.imageBase64,
          assetId: result.assetId ?? null,
          compositionKey: requestedPreviewKey,
          mimeType: result.mimeType,
          model: result.model,
          errorMessage: null,
        }))
      })
      .catch((error: unknown) => {
        if (previewKeyRef.current !== requestedPreviewKey) return
        setDraftPreview((current) => ({
          ...current,
          status: 'error',
          imageUrl: null,
          imageBase64: null,
          assetId: null,
          compositionKey: null,
          mimeType: null,
          model: null,
          errorMessage:
            error instanceof Error
              ? error.message
              : 'AI 룩북을 만들지 못했어요.',
        }))
      })
  }

  const saveDraftPreview = () => {
    if (
      !canSaveCompletedPreview ||
      (!activePreview.assetId && !activePreview.imageBase64) ||
      !activePreview.mimeType ||
      !activePreview.model
    ) {
      return
    }
    requestSave({
      imageBase64: activePreview.imageBase64 ?? '',
      ...(activePreview.assetId ? { assetId: activePreview.assetId } : {}),
      ...(activePreview.imageUrl ? { imageUrl: activePreview.imageUrl } : {}),
      mimeType: activePreview.mimeType,
      model: activePreview.model,
    })
  }

  const isEditorialRead = (!readOnly || showSavedReadView) && !isEditing
  const description = `${draftSeasons.length ? `${formatSeasonLabels(draftSeasons)} · ` : ''}${getOutfitStyleLabel(draftStyle)} · 옷 ${draftItems.length}개`

  return createPortal(
    <section
      ref={detailRef}
      className="classification-page-enter fixed inset-0 z-[90] flex h-dvh flex-col overflow-hidden bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={`${outfit.name} 코디 상세`}
      onKeyDown={trapFocus ? (event) => { if (event.currentTarget.contains(event.target as Node)) trapDialogFocus(event, event.currentTarget) } : undefined}
      inert={isPlannerAssignmentOpen || Boolean(viewedItem)}
    >
      <OutfitDetailHeader name={draftName} description={description} editorialRead={isEditorialRead}
        isEditing={isEditing} isSaving={isSaving || isReadOnlyBusy} backLabel={backLabel} wearSummary={wearSummary}
        onBack={onClose} onEdit={readOnly ? undefined : () => setIsEditing(true)} onEditInfo={() => setIsInfoOpen(true)} onDelete={readOnly ? undefined : () => setIsDeleteConfirmOpen(true)} />

      {hasArchivedItems && <p className="mx-auto w-full max-w-3xl shrink-0 px-4 py-2 text-center text-[11px] text-muted">삭제한 옷도 이 코디의 기록에는 남아 있어요.</p>}

      <div className={`min-h-0 flex-1 px-3 py-3 sm:px-6 sm:py-6 ${isEditing ? '' : 'overflow-y-auto'}`}>
        <div className={`relative mx-auto max-w-3xl ${isEditing ? 'h-full' : 'min-h-full'}`}>
          {isEditing ? <OutfitSlotEditor
            items={activeItems}
            selectedItems={draftItems}
            lookName={draftName}
            onChange={setDraftItems}
            className="h-full w-full"
          /> : isEditorialRead ? <SavedOutfitReadView
            name={draftName}
            description={description}
            items={draftItems}
            wearSummary={wearSummary}
            history={readDetails}
            onOpenItem={(item, trigger) => {
              itemDetailTrigger.current = trigger
              setViewedItem(outfit.outfitItems?.find(saved => saved.id === item.id) ?? items.find(saved => saved.id === item.id) ?? item)
            }}
          /> : <>
            {readComposition ?? <OutfitReadView items={draftItems} />}
            {readDetails}
          </>}
          {isEditing && itemsChanged && outfit.previewImageUrl && (
            <p className="absolute top-3 right-3 left-3 z-20 rounded-xl bg-ink/88 px-3 py-2 text-center text-[11px] font-bold text-white backdrop-blur">
              구성이 바뀌어 저장하면 기존 AI 룩북이 해제돼요.
            </p>
          )}
        </div>
      </div>

      {(!readOnly || outfit.previewImageUrl || readActions) && <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(27,27,24,0.06)]">
        <div className={`mx-auto grid max-w-3xl gap-2 ${isEditorialRead ? 'grid-cols-2' : 'grid-cols-[0.85fr_1.15fr]'}`}>
          {readOnly ? outfit.previewImageUrl && <button type="button" onClick={() => setIsPreviewOpen(true)} disabled={isReadOnlyBusy}
            className="col-span-2 flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-3 text-xs font-bold disabled:opacity-40">
            <Sparkles size={15} aria-hidden="true" /> AI 룩북 보기
          </button> : <>
          {!isEditing && requiresPreviewCredit && <div className="col-span-2"><PreviewCreditSummary /></div>}
          {!isEditing ? <AiCreditActionButton
            hasCreditSummary
            requiresCredit={requiresPreviewCredit}
            label={isPreviewInProgress ? '진행 상태 보기' : hasViewablePreview ? 'AI 룩북 보기' : 'AI 룩북 만들기'}
            adLabel="광고 보고 AI 룩북 만들기"
            onClick={() => {
              if (isPreviewInProgress || hasCurrentDraftPreview) {
                setDraftPreview((current) => ({ ...current, isOpen: true }))
                return
              }
              // 같은 옷의 다른 생성 결과가 있어도 이 코디북에 저장한 사진을 먼저 연다.
              if (outfit.previewImageUrl && !itemsChanged) {
                setIsPreviewOpen(true)
                return
              }
              if (hasRestorablePreview) {
                createDraftPreview()
                return
              }
              createDraftPreview()
            }}
            disabled={
              !isPreviewInProgress && !hasViewablePreview &&
              (hasArchivedItems || Boolean(outfitCompletionMessage) || Boolean(duplicateOutfit) || generateOutfitPreview.isPending || generateOutfitPreview.isRestoringCompleted)
            }
            title={
              archivedItemMessage ?? (duplicateOutfit
                ? `'${duplicateOutfit.name}' 코디와 같은 옷 조합이에요.`
                : outfitCompletionMessage ?? undefined)
            }
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
          >
            {outfit.previewImageUrl && !itemsChanged ? (
              <Sparkles size={15} />
            ) : (
              <ImagePlus size={15} />
            )}
          </AiCreditActionButton> : <button type="button" onClick={requestCancel} disabled={isSaving} className="min-h-12 rounded-xl border border-line bg-canvas px-3 py-3 text-sm font-semibold disabled:opacity-40">취소</button>}
          {!isEditing && <button ref={plannerAssignmentButton} type="button" disabled={!canAssignToPlanner}
            onClick={() => setIsPlannerAssignmentOpen(true)}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-3 text-sm font-bold text-white disabled:opacity-40">
            <CalendarPlus size={16} aria-hidden="true" /> 플래너에 담기
          </button>}
          {isEditing && <button
            type="button"
            onClick={() => requestSave()}
            disabled={
              !isDirty ||
              hasArchivedItems ||
              isSaving ||
              Boolean(outfitCompletionMessage) ||
              Boolean(duplicateOutfit)
            }
            title={
              archivedItemMessage ?? (duplicateOutfit
                ? `'${duplicateOutfit.name}' 코디와 같은 옷 조합이에요.`
                : outfitCompletionMessage ?? undefined)
            }
            className="flex items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Save size={16} />
            {isSaving
              ? '저장 중…'
              : '변경사항 저장'}
          </button>}
          {hasArchivedItems && <p className="col-span-2 text-center text-[10px] text-muted">새로 저장하거나 생성하려면 삭제된 옷을 교체해주세요.</p>}
          </>}
          {readActions && <div className="col-span-2">{readActions}</div>}
        </div>
      </footer>}

      {viewedItem && <WardrobeItemQuickViewModal item={viewedItem} onClose={() => {
        setViewedItem(null)
        window.requestAnimationFrame(() => itemDetailTrigger.current?.focus({ preventScroll: true }))
      }} />}
      {isPlannerAssignmentOpen && createPortal(
        <PlannerOutfitAssignmentDialog outfit={outfit} items={draftItems} trapFocus={trapFocus} onClose={() => {
          setIsPlannerAssignmentOpen(false)
          window.requestAnimationFrame(() => plannerAssignmentButton.current?.focus({ preventScroll: true }))
        }} />, document.body,
      )}

      {isInfoOpen && (
        <div
          className="classification-page-enter fixed inset-0 z-[130] flex items-center justify-center bg-ink/40 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="outfit-info-edit-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsInfoOpen(false)
          }}
        >
          <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-sm flex-col overflow-hidden rounded-[1.75rem] bg-surface shadow-2xl">
            <header className="flex items-center gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 id="outfit-info-edit-title" className="text-base font-semibold">
                  코디 정보 수정
                </h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  이름과 스타일, 입을 계절을 바꿀 수 있어요.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsInfoOpen(false)}
                className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-canvas"
                aria-label="코디 정보 수정 닫기"
              >
                <X size={18} />
              </button>
            </header>
            <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <label className="grid gap-2 text-xs font-black">
                코디 이름
                <input
                  type="text"
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  maxLength={40}
                  className="h-12 rounded-xl border border-line bg-canvas px-3 text-sm font-bold outline-none focus:border-accent"
                />
              </label>
              <fieldset className="mt-5">
                <legend className="mb-2 text-xs font-black">스타일 카테고리</legend>
                <OutfitStyleSelector
                  value={draftStyle}
                  options={styleOptions}
                  onChange={setDraftStyle}
                />
              </fieldset>
              <fieldset className="mt-5">
                <legend className="text-xs font-black">입을 계절</legend>
                <p className="mt-1 text-[11px] text-muted">
                  여러 계절을 함께 선택할 수 있어요.
                </p>
                <div className="mt-2">
                  <SeasonMultiSelect
                    value={draftSeasons}
                    onChange={setDraftSeasons}
                  />
                </div>
              </fieldset>
            </div>
            <footer className="border-t border-line px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setIsInfoOpen(false)}
                disabled={
                  !draftName.trim() ||
                  !draftStyle ||
                  draftSeasons.length === 0
                }
                className="w-full rounded-xl bg-ink px-3 py-3 text-sm font-bold text-white disabled:opacity-40"
              >
                적용
              </button>
            </footer>
          </div>
        </div>
      )}

      {isPreviewOpen && !completedPreview && outfit.previewImageUrl && (
        <SavedOutfitPreviewDialog
          items={originalItems}
          imageUrl={outfit.previewImageUrl}
          outfitName={outfit.name}
          onClose={() => setIsPreviewOpen(false)}
          onRegenerate={readOnly || hasArchivedItems ? undefined : () => {
            setIsPreviewOpen(false)
            createDraftPreview(true)
          }}
        />
      )}
      <OutfitPreviewDialogView
        creditSummary={<PreviewCreditSummary />}
        selectedItems={completedPreview ? getPreviewItemsById(completedPreview.itemIds, [...originalItems, ...items]) : draftItems}
        preview={activePreview}
        generatePreview={createDraftPreview}
        closePreview={closeDraftPreview}
        onRetryLoad={completedPreview ? () => void completedAsset.refetch() : undefined}
        onPrimary={canSaveCompletedPreview ? saveDraftPreview : closeDraftPreview}
        primaryAction={canSaveCompletedPreview ? 'save' : 'close'}
        primaryLabel={
          !canSaveCompletedPreview ? '닫기' : itemsChanged ? '수정한 코디에 저장' : '새 AI 룩북으로 저장'
        }
        isPrimaryPending={isSaving}
      />
      {isEditing && isDirty && !isSaving && (
        <OutfitEditLeaveDialog
          cancelRequested={cancelRequested}
          onContinue={() => setCancelRequested(false)}
          onDiscard={cancelEdit}
        />
      )}
      {saveChoice && (
        <ConfirmDialog
          title="어떻게 저장할까요?"
          description="새 코디로 저장하면 원본도 남아요."
          confirmLabel="새 코디로 저장"
          alternativeAction={{ label: '기존 코디에 반영', onSelect: () => void finishSave('existing', saveChoice.previewImage) }}
          tone="accent"
          pendingLabel="저장 중…"
          isPending={isSaving}
          onCancel={() => setSaveChoice(null)}
          onConfirm={() => void finishSave('new', saveChoice.previewImage)}
        />
      )}
      {isDeleteConfirmOpen && (
        <ConfirmDialog
          title="코디북에서 삭제할까요?"
          description={`${outfit.name} 코디가 코디북에서 삭제돼요. 플래너에 저장한 코디와 착용 기록은 유지돼요.`}
          confirmLabel="코디 삭제"
          isPending={deleteOutfit.isPending}
          onCancel={() => setIsDeleteConfirmOpen(false)}
          onConfirm={() => {
            void deleteOutfit
              .mutateAsync(outfit.id)
              .then(() => {
                removeOutfit(outfit.id)
                pushToast('코디북에서 삭제했어요.', 'success')
                onClose()
              })
              .catch((error: unknown) => {
                pushToast(
                  error instanceof Error
                    ? error.message
                    : '코디를 삭제하지 못했어요.',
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
