import { PreviewCreditSummary } from '../components/PreviewCreditSummary'
import { useOutfitComposerLeaveGuard } from '../hooks/useOutfitComposerLeaveGuard'
import { useRestorePreviewJob } from '../hooks/useRestorePreviewJob'
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import type {
  Season,
  WardrobeItem,
} from '@closet/types'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { outfitStyleOptions } from '../../../constants/styleOptions'
import { allSeasons } from '../../../constants/seasons'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { useUiStore } from '../../../stores/useUiStore'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { useClosetStore } from '../../closet/stores/useClosetStore'
import { PlannerSaveIntent } from '../../plan/components/PlannerSaveIntent'
import { usePlannerComposerSave } from '../../plan/hooks/usePlannerComposerSave'
import { readWearHistoryDate } from '../../wear-history/utils/temperatureHistory'
import { useMeQuery } from '../../settings/api/profileQueries'
import { OutfitComposerHeader } from '../components/OutfitComposerHeader'
import { OutfitCompletionActions } from '../components/OutfitCompletionActions'
import { OutfitMatchPanel } from '../components/OutfitMatchPanel'
import { OutfitPreviewDialog } from '../components/OutfitPreviewDialog'
import { OutfitSaveDialog } from '../components/OutfitSaveDialog'
import { SavedOutfitPreviewDialog } from '../components/SavedOutfitPreviewDialog'
import {
  useCreateOutfitMutation,
  useGenerateOutfitPreviewMutation,
  useOutfitPreviewAssetQuery,
} from '../api/lookbookQueries'
import {
  createOutfitComposerState,
  OutfitComposerContext,
  outfitComposerReducer,
} from '../contexts/OutfitComposerContext'
import { useLookbookStore } from '../stores/useLookbookStore'
import {
  createOutfitLayer,
  createOutfitLayers,
} from '../utils/createOutfitLayer'
import {
  findDuplicateOutfit,
  getOutfitCompletionMessage,
} from '../utils/outfitComposition'
import {
  createLookbookOutfitPath,
  getOutfitComposerBackPath,
  setOutfitComposerLayers,
  shouldExitOutfitComposer,
} from '../utils/outfitComposerNavigation'
import {
  cacheOutfitPreview,
  getOutfitPreviewCompositionKey,
  readCachedOutfitPreview,
} from '../utils/outfitPreviewCache'
import { getPreviewItemsById } from '../utils/savedOutfitItems'
import {
  applyOutfitLayerSlot, getOutfitLayerSlot,
} from '../utils/outfitSelection'
import type { OutfitWardrobeItem } from '../types'
import './OutfitComposerPage.css'

function focusLeaveDialog(dialog: HTMLDivElement | null) {
  dialog?.querySelector('button')?.focus({ preventScroll: true })
}

function getDefaultOutfitName(
  selectedItems: WardrobeItem[],
  outfitCount: number,
) {
  if (!selectedItems[0]) return `코디 ${outfitCount + 1}`
  if (selectedItems.length === 2) {
    return `${selectedItems[0].name} + ${selectedItems[1].name}`
  }
  return `${selectedItems[0].name} 코디`
}

function getCommonSeasons(items: WardrobeItem[]) {
  if (items.length === 0 || items.some((item) => item.seasons.length === 0)) {
    return []
  }
  return allSeasons.filter((season) =>
    items.every((item) => item.seasons.includes(season)),
  )
}

/** 옷장·코디북 → 새 Look 만들기. 옷장 아이템을 선택해 조합 보드에 놓고 확인 화면까지 이어지는 편집 상태를 관리한다. 저장·AI 이미지 생성은 기존 mutation에 요청한다. */
export function OutfitComposerPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const items = useClosetStore((state) => state.items)
  const outfits = useLookbookStore((state) => state.outfits)
  const addOutfit = useLookbookStore((state) => state.addOutfit)
  const createOutfit = useCreateOutfitMutation()
  useRestorePreviewJob(searchParams.get('previewJobId'))
  const previewAssetId = searchParams.get('previewAssetId')
  const previewRouteState = searchParams.get('preview')
  const shouldRestorePreview = previewRouteState === 'open'
  const shouldRestorePreviewFailure = previewRouteState === 'failed'
  const restoredPreview = useOutfitPreviewAssetQuery(previewAssetId)
  const meQuery = useMeQuery()
  const pushToast = useUiStore((state) => state.pushToast)

  // 편집 중 URL의 items가 바뀌어도 최초 아이템과 복귀 경로는 유지한다.
  const [initialItemIds] = useState(
    () => (searchParams.get('items') ?? '').split(',').filter(Boolean),
  )
  const [initialLayerParams] = useState(() => new URLSearchParams(searchParams))
  const routeItemIdsValue = searchParams.get('items') ?? ''
  const routeItemIds = useMemo(
    () => routeItemIdsValue.split(',').filter(Boolean),
    [routeItemIdsValue],
  )
  const notificationItems = useMemo(
    () => shouldRestorePreview || shouldRestorePreviewFailure ? getPreviewItemsById(routeItemIds, items) : undefined,
    [shouldRestorePreview, shouldRestorePreviewFailure, routeItemIds, items],
  )
  const initialItems = useMemo(
    () =>
      initialItemIds.flatMap((itemId) => {
        const item = items.find((candidate) => candidate.id === itemId)
        return item ? [item] : []
      }),
    [items, initialItemIds],
  )
  const planDate = readWearHistoryDate(searchParams.get('planDate'), '') || null
  const backPath = getOutfitComposerBackPath(searchParams.get('from') ?? (planDate ? `/plan?view=today&date=${planDate}` : null))
  // 저장된 조합은 편집 화면에 남아 있어도 폐기 확인 없이 복귀한다.
  const finishPlannerSave = useCallback(() => navigate(backPath, { replace: true, state: { composerSaved: true } }), [backPath, navigate])
  const plannerSave = usePlannerComposerSave(planDate, finishPlannerSave)
  const initializedFromQueryRef = useRef(
    initialItemIds.length === 0 || initialItems.length > 0,
  )
  const hydratedNotificationRouteRef = useRef<string | null>(null)
  const previewRequestVersionRef = useRef(0)

  const [composerState, dispatch] = useReducer(
    outfitComposerReducer,
    {
      layers: createOutfitLayers(initialItems, initialLayerParams),
      originItemIds: initialItemIds,
    },
    ({ layers, originItemIds }) =>
      createOutfitComposerState(layers, originItemIds),
  )
  const [style, setStyle] = useState<string>(
    () => searchParams.get('style') ?? '',
  )
  const [outfitSeasons, setOutfitSeasons] = useState<Season[]>(() =>
    getCommonSeasons(initialItems),
  )
  // 사용자가 직접 입력한 이름은 저장 시트를 닫고 옷을 교체해도 보존한다.
  const [customName, setOutfitName] = useState<string | null>(null)
  const [isSavedLookbookOpen, setIsSavedLookbookOpen] = useState(false)
  const [isWardrobeExpanded, changeWardrobeExpanded] = useState(false)
  const { layers, step } = composerState
  const availableStyleOptions = useMemo(() => {
    const defaultValues = new Set<string>(
      outfitStyleOptions.map((option) => option.value),
    )
    const customStyles = [...new Set(outfits.map((outfit) => outfit.style))]
      .filter((outfitStyle) => !defaultValues.has(outfitStyle))
      .map((outfitStyle) => ({ label: outfitStyle, value: outfitStyle }))
    return [...outfitStyleOptions, ...customStyles]
  }, [outfits])
  const selectedIds = layers.map((layer) => layer.wardrobeItemId)
  const duplicateOutfit = findDuplicateOutfit(outfits, selectedIds)
  const existingOutfitPath = !planDate && duplicateOutfit ? createLookbookOutfitPath(duplicateOutfit.id) : undefined
  const hasDraft = layers.length > 0 && !plannerSave.showCopyPrompt && !plannerSave.isSaving && !createOutfit.isPending
  const blocker = useOutfitComposerLeaveGuard(hasDraft, { existingOutfitPath })
  const selectedItems: OutfitWardrobeItem[] = layers.flatMap(({ wardrobeItemId, slot, isBaseLayer }) => {
    const item = items.find((candidate) => candidate.id === wardrobeItemId)
    if (!item) return []
    const positionedItem = applyOutfitLayerSlot(item, slot)
    return [isBaseLayer ? { ...positionedItem, isBaseLayer: true } : positionedItem]
  })
  const outfitName = customName ?? getDefaultOutfitName(selectedItems, outfits.length)
  const outfitCompletionMessage = getOutfitCompletionMessage(selectedItems)
  const previewMutation = useGenerateOutfitPreviewMutation(outfitCompletionMessage ? undefined : { selectedItemIds: selectedIds, style })
  const currentPreviewCompositionKey = getOutfitPreviewCompositionKey(
    selectedIds,
    style,
  )
  const cachedCurrentPreview = meQuery.data?.id
    ? readCachedOutfitPreview(meQuery.data.id, currentPreviewCompositionKey)
    : undefined
  const hasGeneratedPreview =
    composerState.preview.status === 'success' &&
    composerState.preview.compositionKey === currentPreviewCompositionKey &&
    Boolean(
      (composerState.preview.assetId || composerState.preview.imageBase64) &&
        composerState.preview.mimeType &&
        composerState.preview.model,
    )
  const isSaveStepOpen = step === 'save'

  const shouldReturnToOrigin = shouldExitOutfitComposer(composerState)

  const goBackStep = useCallback(() => {
    if (isSavedLookbookOpen) {
      setIsSavedLookbookOpen(false)
      return
    }
    if (isWardrobeExpanded) {
      changeWardrobeExpanded(false)
      return
    }
    if (shouldReturnToOrigin) {
      navigate(backPath, { replace: true })
      return
    }
    dispatch({ type: 'GO_BACK' })
  }, [backPath, changeWardrobeExpanded, isSavedLookbookOpen, isWardrobeExpanded, navigate, shouldReturnToOrigin])

  const requestClose = useCallback(() => {
    navigate(backPath, { replace: true })
  }, [backPath, navigate])

  useEffect(() => {
    if (initializedFromQueryRef.current || items.length === 0) return
    const resolvedItems = initialItemIds.flatMap((itemId) => {
      const item = items.find((candidate) => candidate.id === itemId)
      return item ? [item] : []
    })
    previewRequestVersionRef.current += 1
    dispatch({
      type: 'HYDRATE',
      layers: createOutfitLayers(resolvedItems, initialLayerParams),
      originItemIds: resolvedItems.map((item) => item.id),
    })
    initializedFromQueryRef.current = true
  }, [items, initialItemIds, initialLayerParams])

  useEffect(() => {
    if (
      (previewRouteState !== 'open' && previewRouteState !== 'failed') ||
      routeItemIds.length === 0 ||
      items.length === 0
    ) return

    const routeKey = `${previewRouteState}:${previewAssetId ?? ''}:${routeItemIdsValue}:${searchParams.get('baseLayers')}:${searchParams.get('outerItems')}:${searchParams.get('midlayerItems')}`
    if (hydratedNotificationRouteRef.current === routeKey) return

    const resolvedItems = notificationItems
    if (!resolvedItems || resolvedItems.length !== routeItemIds.length) return

    previewRequestVersionRef.current += 1
    dispatch({
      type: 'HYDRATE',
      layers: createOutfitLayers(resolvedItems, searchParams),
      originItemIds: routeItemIds,
    })
    const routeStyle = searchParams.get('style')
    initializedFromQueryRef.current = true
    hydratedNotificationRouteRef.current = routeKey

    const syncDetailsTimer = window.setTimeout(() => {
      setStyle(routeStyle ?? '')
      setOutfitSeasons(getCommonSeasons(resolvedItems))
      setOutfitName(null)
    }, 0)
    return () => window.clearTimeout(syncDetailsTimer)
  }, [
    items,
    notificationItems,
    outfits.length,
    previewAssetId,
    previewRouteState,
    routeItemIds,
    routeItemIdsValue,
    searchParams,
  ])

  // 완료 링크를 열면 이미지 조회 중인 화면으로 전환해 이전 실패 상태를 지운다.
  useEffect(() => {
    if (shouldRestorePreview && previewAssetId) dispatch({ type: 'OPEN_PREVIEW' })
  }, [previewAssetId, shouldRestorePreview])

  useEffect(() => {
    if (!shouldRestorePreview || !restoredPreview.data) return
    dispatch({
      type: 'PREVIEW_SUCCESS',
      imageUrl: restoredPreview.data.imageUrl,
      assetId: restoredPreview.data.assetId,
      compositionKey: getOutfitPreviewCompositionKey(
        routeItemIds,
        searchParams.get('style') ?? '',
      ),
      mimeType: restoredPreview.data.mimeType,
      model: restoredPreview.data.model,
      open: true,
    })
  }, [restoredPreview.data, routeItemIds, searchParams, shouldRestorePreview])

  useEffect(() => {
    if (!meQuery.data?.id || !restoredPreview.data || !shouldRestorePreview) {
      return
    }
    cacheOutfitPreview(
      meQuery.data.id,
      getOutfitPreviewCompositionKey(
        routeItemIds,
        searchParams.get('style') ?? '',
      ),
      restoredPreview.data,
    )
  }, [
    meQuery.data?.id,
    restoredPreview.data,
    routeItemIds,
    searchParams,
    shouldRestorePreview,
  ])

  useEffect(() => {
    if (!shouldRestorePreview || restoredPreview.isFetching || !restoredPreview.error) return
    dispatch({
      type: 'PREVIEW_ERROR',
      message:
        restoredPreview.error instanceof Error
          ? restoredPreview.error.message
          : '완성된 AI 룩북을 불러오지 못했어요.',
      open: true,
    })
  }, [restoredPreview.error, restoredPreview.isFetching, shouldRestorePreview])

  useEffect(() => {
    if (!shouldRestorePreviewFailure) return
    dispatch({
      type: 'PREVIEW_ERROR',
      message: 'AI 룩북을 완성하지 못했어요. 다시 만들기를 눌러주세요.',
      open: true,
    })
  }, [routeItemIdsValue, shouldRestorePreviewFailure])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (plannerSave.showCopyPrompt) {
          if (!plannerSave.isCopying) finishPlannerSave()
          return
        }
        if (plannerSave.isSaving) return
        if (blocker.state === 'blocked') {
          blocker.reset()
          return
        }
        goBackStep()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [goBackStep, blocker, plannerSave.showCopyPrompt, plannerSave.isCopying, plannerSave.isSaving, finishPlannerSave])

  const duplicateMessage = duplicateOutfit
    ? `같은 옷 조합이 이미 '${duplicateOutfit.name}' 코디로 저장되어 있어요.`
    : null
  const savedLookbookImageUrl = duplicateOutfit?.previewImageUrl
  const canUseSavedLookbookPreview = Boolean(
    savedLookbookImageUrl && composerState.compositionRevision === 0,
  )
  useEffect(() => {
    if (!initializedFromQueryRef.current) return
    if (
      (previewRouteState === 'open' || previewRouteState === 'failed') &&
      selectedIds.join(',') !== routeItemIdsValue
    ) return
    const nextSearchParams = new URLSearchParams(searchParams)
    setOutfitComposerLayers(nextSearchParams, layers)
    if (nextSearchParams.toString() !== searchParams.toString()) {
      setSearchParams(nextSearchParams, { replace: true })
    }
  }, [
    previewRouteState,
    routeItemIdsValue,
    searchParams,
    selectedIds,
    layers,
    setSearchParams,
  ])

  const invalidateStoredPreview = () => {
    previewRequestVersionRef.current += 1
    if (!previewAssetId && !searchParams.has('preview')) return

    const nextSearchParams = new URLSearchParams(searchParams)
    nextSearchParams.delete('previewAssetId')
    nextSearchParams.delete('preview')
    setSearchParams(nextSearchParams, { replace: true })
  }

  /** 공통 편집기의 한 번의 변경을 기존 초안 명령으로 전달해 교체 위치와 원본 복귀 규칙을 유지한다. */
  const updateItems = (next: OutfitWardrobeItem[]) => {
    const added = next.find(item => !item.isBaseLayer && !selectedIds.includes(item.id))
    const removed = selectedItems.find(item => !item.isBaseLayer && !next.some(candidate => candidate.id === item.id))
    const itemIds = next.filter(item => item.isBaseLayer).map(item => item.id)
    const previous = layers.filter(layer => layer.isBaseLayer).map(layer => layer.wardrobeItemId)
    if (!added && !removed && previous.length === itemIds.length && previous.every((id, i) => id === itemIds[i])) return
    invalidateStoredPreview()
    if (added) {
      const original = items.find(item => item.id === added.id)
      const slot = original && original.category !== added.category ? getOutfitLayerSlot(original, added.category) : undefined
      if (removed) dispatch({ type: 'REPLACE_ITEM', oldItemId: removed.id, newItemId: added.id, slot })
      else dispatch({ type: 'ADD_ITEM', layer: { ...createOutfitLayer(added, layers), slot } })
    } else if (removed) dispatch({ type: 'REMOVE_ITEM', itemId: removed.id })
    else dispatch({ type: 'SET_BASE_LAYERS', itemIds })
    changeWardrobeExpanded(false)
  }

  const resetLayout = () => {
    invalidateStoredPreview()
    changeWardrobeExpanded(false)
    dispatch({ type: 'RESET' })
    setOutfitName(null)
    setOutfitSeasons([])
    pushToast('선택한 옷을 모두 해제했어요.')
  }

  const plannerAddLabel = plannerSave.confirmWorn ? '입은 코디로 기록' : '플래너에 추가하기'
  const addToPlanner = () => {
    if (outfitCompletionMessage) return
    const preview = composerState.preview
    void plannerSave.save({
      items: layers.map(({ wardrobeItemId, order, slot, isBaseLayer }) => ({ wardrobeItemId, layerOrder: order, slot, isBaseLayer })),
      name: isSaveStepOpen ? outfitName.trim() || undefined : undefined,
      style: style || undefined,
      seasons: outfitSeasons.length ? outfitSeasons : undefined,
      previewImage: hasGeneratedPreview && preview.mimeType && preview.model ? {
        assetId: preview.assetId ?? undefined, imageBase64: preview.imageBase64, mimeType: preview.mimeType, model: preview.model,
      } : undefined,
    })
  }

  const openSaveStep = () => {
    if (outfitCompletionMessage) {
      pushToast(outfitCompletionMessage, 'error')
      return
    }
    if (!planDate && duplicateOutfit) {
      pushToast(duplicateMessage!, 'error')
      return
    }
    if (outfitSeasons.length === 0) {
      setOutfitSeasons(getCommonSeasons(selectedItems))
    }
    dispatch({ type: 'OPEN_SAVE' })
  }

  const addPreviewToLookbook = () => {
    if (planDate) {
      addToPlanner()
      return
    }
    if (duplicateOutfit) {
      pushToast(duplicateMessage!, 'error')
      return
    }
    if (outfitSeasons.length === 0) {
      setOutfitSeasons(getCommonSeasons(selectedItems))
    }
    closePreview()
    dispatch({ type: 'OPEN_SAVE' })
  }

  const saveOutfit = async () => {
    if (outfitCompletionMessage) {
      pushToast(outfitCompletionMessage, 'error')
      return
    }

    if (duplicateOutfit) {
      pushToast(duplicateMessage!, 'error')
      return
    }

    if (!style) {
      pushToast('코디 스타일을 선택해주세요.', 'error')
      return
    }

    if (outfitSeasons.length === 0) {
      pushToast('코디를 입을 계절을 선택해주세요.', 'error')
      return
    }

    const name = outfitName.trim()
    if (!name) {
      pushToast('코디 이름을 입력해주세요.', 'error')
      return
    }

    try {
      const savedOutfit = await createOutfit.mutateAsync({
        name,
        style,
        seasons: outfitSeasons,
        items: layers.map((layer) => ({
          wardrobeItemId: layer.wardrobeItemId,
          layerOrder: layer.order,
          slot: layer.slot,
          isBaseLayer: layer.isBaseLayer,
        })),
        previewImageAssetId: hasGeneratedPreview
          ? composerState.preview.assetId ?? undefined
          : undefined,
        previewImage: hasGeneratedPreview && !composerState.preview.assetId
          ? {
              imageBase64: composerState.preview.imageBase64!,
              mimeType: composerState.preview.mimeType!,
              model: composerState.preview.model!,
            }
          : undefined,
      })
      addOutfit(savedOutfit)
    } catch (error) {
      pushToast(
        error instanceof Error ? error.message : '코디를 저장하지 못했어요.',
        'error',
      )
      return
    }
    pushToast('코디북에 새 코디를 저장했어요.', 'success')
    navigate('/lookbook', { replace: true, state: { composerSaved: true } })
  }

  const generatePreview = (forceNew = false) => {
    if (outfitCompletionMessage) {
      pushToast(outfitCompletionMessage, 'error')
      return
    }
    if (!forceNew && previewAssetId) {
      if (restoredPreview.data) {
        dispatch({
          type: 'PREVIEW_SUCCESS',
          imageUrl: restoredPreview.data.imageUrl,
          assetId: restoredPreview.data.assetId,
          compositionKey: currentPreviewCompositionKey,
          mimeType: restoredPreview.data.mimeType,
          model: restoredPreview.data.model,
          open: true,
        })
      } else {
        const nextSearchParams = new URLSearchParams(searchParams)
        nextSearchParams.set('preview', 'open')
        setSearchParams(nextSearchParams, { replace: true })
        void restoredPreview.refetch()
      }
      return
    }
    const requestedPreviewVersion = previewRequestVersionRef.current
    const requestedItemIds = [...selectedIds]
    const requestedStyle = style
    const requestedCompositionKey = getOutfitPreviewCompositionKey(
      requestedItemIds,
      requestedStyle,
    )

    const restoreCompleted = !forceNew && Boolean(previewMutation.completedPreview || previewMutation.hasCompletedPreview || previewMutation.isCompletedLookupError)
    if (!restoreCompleted && !forceNew && cachedCurrentPreview) {
      dispatch({
        type: 'PREVIEW_SUCCESS',
        imageUrl: cachedCurrentPreview.imageUrl,
        assetId: cachedCurrentPreview.assetId,
        compositionKey: requestedCompositionKey,
        mimeType: cachedCurrentPreview.mimeType,
        model: cachedCurrentPreview.model,
        open: true,
      })
      return
    }

    if (previewMutation.isPending || previewMutation.isRestoringCompleted) return
    if (forceNew && searchParams.has('preview')) {
      const nextSearchParams = new URLSearchParams(searchParams)
      nextSearchParams.delete('preview')
      nextSearchParams.delete('previewAssetId')
      nextSearchParams.delete('previewJobId')
      setSearchParams(nextSearchParams, { replace: true })
    }
    dispatch({ type: 'OPEN_PREVIEW' })

    void (restoreCompleted
      ? previewMutation.completedPreview ? Promise.resolve(previewMutation.completedPreview) : previewMutation.restoreCompletedAsync()
      : previewMutation.mutateAsync({ selectedItemIds: requestedItemIds, style: requestedStyle }))
      .then((result) => {
        if (
          meQuery.data?.id &&
          result.assetId &&
          result.imageUrl
        ) {
          cacheOutfitPreview(meQuery.data.id, requestedCompositionKey, {
            assetId: result.assetId,
            imageUrl: result.imageUrl,
            mimeType: result.mimeType,
            model: result.model,
          })
        }
        if (previewRequestVersionRef.current !== requestedPreviewVersion) return
        dispatch({
          type: 'PREVIEW_SUCCESS',
          imageUrl:
            result.imageUrl ??
            `data:${result.mimeType};base64,${result.imageBase64}`,
          imageBase64: result.imageBase64,
          assetId: result.assetId,
          compositionKey: requestedCompositionKey,
          mimeType: result.mimeType,
          model: result.model,
        })
        if (result.assetId) {
          const nextSearchParams = new URLSearchParams(searchParams)
          nextSearchParams.delete('preview')
          nextSearchParams.delete('previewJobId')
          nextSearchParams.set('previewAssetId', result.assetId)
          if (requestedStyle) nextSearchParams.set('style', requestedStyle)
          setSearchParams(nextSearchParams, { replace: true })
        }
      })
      .catch((error: unknown) => {
        if (previewRequestVersionRef.current !== requestedPreviewVersion) return
        dispatch({
          type: 'PREVIEW_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'AI 룩북을 만들지 못했어요.',
        })
      })
  }

  const openAiLookbook = () => {
    if (composerState.preview.status === 'loading') {
      dispatch({ type: 'REOPEN_PREVIEW' })
      return
    }
    if (previewMutation.completedPreview || previewMutation.hasCompletedPreview || previewMutation.isCompletedLookupError) {
      generatePreview()
      return
    }
    if (hasGeneratedPreview && composerState.preview.imageUrl) {
      dispatch({ type: 'REOPEN_PREVIEW' })
      return
    }
    if (canUseSavedLookbookPreview) {
      setIsSavedLookbookOpen(true)
      return
    }
    generatePreview()
  }

  const updateOutfitStyle = (nextStyle: string) => {
    if (nextStyle === style) return

    // 저장 화면에서 정하는 코디북 분류는 완성한 이미지를 지우지 않는다.
    // 편집 화면의 생성 스타일을 바꾸는 경우에는 이전 이미지를 무효화한다.
    const keepPreview = hasGeneratedPreview && (!style || isSaveStepOpen)
    const nextSearchParams = new URLSearchParams(searchParams)
    if (nextStyle) nextSearchParams.set('style', nextStyle)
    else nextSearchParams.delete('style')
    nextSearchParams.delete('preview')

    if (keepPreview) {
      const nextCompositionKey = getOutfitPreviewCompositionKey(selectedIds, nextStyle)
      dispatch({
        type: 'REKEY_PREVIEW',
        previousCompositionKey: currentPreviewCompositionKey,
        compositionKey: nextCompositionKey,
      })

      const { assetId, imageUrl, mimeType, model } = composerState.preview
      if (assetId) {
        nextSearchParams.set('previewAssetId', assetId)
        if (meQuery.data?.id && imageUrl && mimeType && model) {
          cacheOutfitPreview(
            meQuery.data.id,
            nextCompositionKey,
            { assetId, imageUrl, mimeType, model },
            { replacesCompositionKey: currentPreviewCompositionKey },
          )
        }
      } else {
        nextSearchParams.delete('previewAssetId')
      }
    } else {
      previewRequestVersionRef.current += 1
      nextSearchParams.delete('previewAssetId')
      dispatch({ type: 'INVALIDATE_PREVIEW' })
    }

    setStyle(nextStyle)
    if (nextSearchParams.toString() !== searchParams.toString()) {
      setSearchParams(nextSearchParams, { replace: true })
    }
  }

  const closePreview = () => {
    dispatch({ type: 'CLOSE_PREVIEW' })
    if (!searchParams.has('preview')) return

    const nextSearchParams = new URLSearchParams(searchParams)
    nextSearchParams.delete('preview')
    setSearchParams(nextSearchParams, { replace: true })
  }

  const composerSession = {
    items,
    selectedIds,
    selectedItems,
    updateItems,
    step: step === 'save' ? composerState.returnStep : step,
    isSaveOpen: isSaveStepOpen,
    preview: composerState.preview,
    goBackStep,
    requestClose,
    reset: resetLayout,
    generatePreview,
    addPreviewToLookbook,
    closePreview,
    outfitName,
    outfitStyle: style,
    outfitSeasons,
    styleOptions: availableStyleOptions,
    includesPreview: hasGeneratedPreview,
    isSaving: createOutfit.isPending || plannerSave.isSaving,
    isPersisting: createOutfit.isPending || plannerSave.isSaving,
    setOutfitName,
    setOutfitStyle: updateOutfitStyle,
    setOutfitSeasons,
    saveOutfit: planDate ? addToPlanner : () => void saveOutfit(),
    closeSave: () => dispatch({ type: 'GO_BACK' }),
  }

  return createPortal(
    <OutfitComposerContext.Provider value={composerSession}>
      <section inert={blocker.state === 'blocked'} className="classification-page-enter fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas" role="dialog" aria-modal="true" aria-label="코디 맞춰보기">
        <div inert={plannerSave.isSaving || plannerSave.showCopyPrompt || isSaveStepOpen || isWardrobeExpanded}>
          <OutfitComposerHeader onOpenInfo={planDate && !outfitCompletionMessage ? openSaveStep : undefined}
            isInfoDisabled={isWardrobeExpanded || plannerSave.isSaving || plannerSave.showCopyPrompt} />
        </div>

        <div className="outfit-composer__editor min-h-0 flex-1 bg-canvas" inert={plannerSave.isSaving || plannerSave.showCopyPrompt || isSaveStepOpen || isWardrobeExpanded}>
          <OutfitMatchPanel isWardrobeExpanded={isWardrobeExpanded} onWardrobeExpandedChange={changeWardrobeExpanded} />
        </div>

        {!isSaveStepOpen && (
          <footer className={`outfit-composer__footer shrink-0 border-t border-line bg-surface px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(27,27,24,0.06)]${isWardrobeExpanded ? ' outfit-composer__footer--covered' : ''}`}>
            <div className="mx-auto max-w-2xl">
              {planDate && planDate <= plannerSave.today && !outfitCompletionMessage && <div className="mb-2">
                <PlannerSaveIntent date={planDate} today={plannerSave.today} confirmWorn={plannerSave.confirmWorn}
                  onChange={plannerSave.setConfirmWorn} disabled={plannerSave.isSaving || plannerSave.showCopyPrompt} />
              </div>}
              <OutfitCompletionActions
                isPreviewPending={composerState.preview.status === 'loading'}
                isRestoringPreview={previewMutation.isPending || previewMutation.isRestoringCompleted}
                canResumePreview={previewMutation.willResume || previewMutation.hasCompletedPreview || previewMutation.isCompletedLookupError}
                completionMessage={outfitCompletionMessage}
                isEmpty={selectedItems.length === 0}
                duplicateMessage={planDate ? null : duplicateMessage}
                completeLabel={planDate ? (plannerSave.isSaving ? '저장 중…' : plannerAddLabel) : undefined}
                isCompleting={plannerSave.isSaving || plannerSave.showCopyPrompt}
                existingOutfitPath={existingOutfitPath}
                hasAvailableLookbook={Boolean(
                  canUseSavedLookbookPreview ||
                    previewMutation.hasCompletedPreview ||
                    previewMutation.isCompletedLookupError ||
                    hasGeneratedPreview ||
                    Boolean(cachedCurrentPreview),
                )}
                onOpenLookbook={openAiLookbook}
                onComplete={planDate ? addToPlanner : openSaveStep}
              />
            </div>
          </footer>
        )}
        {!plannerSave.showCopyPrompt && <OutfitPreviewDialog
          notificationItems={notificationItems}
          isReadOnly={!planDate && Boolean(duplicateOutfit)}
          primaryLabel={planDate ? plannerAddLabel : undefined}
          isPrimaryPending={plannerSave.isSaving}
          creditSummary={<PreviewCreditSummary />}
          onRetryLoad={shouldRestorePreview && previewAssetId ? () => {
            dispatch({ type: 'OPEN_PREVIEW' })
            void restoredPreview.refetch()
          } : undefined}
        />}
        {!plannerSave.showCopyPrompt && <OutfitSaveDialog plannerLabel={planDate ? plannerAddLabel : undefined} />}
        {isSavedLookbookOpen &&
          canUseSavedLookbookPreview &&
          savedLookbookImageUrl &&
          duplicateOutfit && (
          <SavedOutfitPreviewDialog
            items={selectedItems}
            imageUrl={savedLookbookImageUrl}
            outfitName={duplicateOutfit.name}
            onClose={() => setIsSavedLookbookOpen(false)}
          />
          )}
        {plannerSave.showCopyPrompt && (
          <ConfirmDialog
            title="코디북에도 추가할까요?"
            description="플래너에 저장했어요. 코디북에 추가하면 다른 날에도 바로 꺼내 쓸 수 있어요."
            confirmLabel="코디북에 추가"
            cancelLabel="나중에"
            tone="accent"
            pendingLabel="추가하는 중…"
            isPending={plannerSave.isCopying}
            onCancel={finishPlannerSave}
            onConfirm={() => void plannerSave.saveCopy()}
          />
        )}
      </section>
      {blocker.state === 'blocked' && (
        <div ref={focusLeaveDialog} onKeyDown={event => trapDialogFocus(event, event.currentTarget)}>
          <ConfirmDialog
            title="코디 만들기를 닫을까요?"
            description="저장하지 않은 아이템 조합은 사라져요."
            confirmLabel="닫기"
            onCancel={blocker.reset}
            onConfirm={blocker.proceed}
          />
        </div>
      )}
    </OutfitComposerContext.Provider>,
    document.body,
  )
}
