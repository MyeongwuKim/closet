import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getAccessToken } from '../../../lib/auth'
import { isNativeWebViewRuntime, type NativeSharedWardrobePhotoSummary } from '../../../native-bridge'
import {
  flushFinalizedSharedPhotos, getSharedPhotoStateRevision, isSharedPhotoAvailable, subscribeSharedPhotoState,
} from '../utils/sharedWardrobePhotoReceipt'
import {
  hasLegacySharedPhotos, isSharedPhotoSummary, markLegacySharedPhotosPending,
  readSharedWardrobePhotoFiles, setLegacySharedPhotoIds, SHARED_PHOTOS_EVENT,
} from '../utils/sharedWardrobePhotoInbox'

interface InboxSnapshot {
  token: string
  revision: number
  photos: NativeSharedWardrobePhotoSummary[]
  legacyFiles?: Map<string, File>
  legacyThumbnails?: Record<string, string>
  error?: string
}

const EMPTY_THUMBNAILS: Record<string, string> = {}

/**
 * 옷장에서는 대기 사진의 메타데이터와 처음 몇 장의 썸네일만 읽고, 수집함은 필요한 썸네일을 순차 조회한다.
 * 구버전 앱은 공유 도착 신호만 표시하며 수집함을 직접 열었을 때 원본을 읽는다.
 */
export function useSharedWardrobePhotoInbox({
  enabled, requested = false, previewLimit, allowLegacyRead = false,
}: { enabled: boolean; requested?: boolean; previewLimit: number; allowLegacyRead?: boolean }) {
  const token = getAccessToken()
  const bridge = isNativeWebViewRuntime() ? window.ClosetNative : undefined
  const supported = Boolean(bridge?.getSharedWardrobePhotos && bridge.acknowledgeSharedWardrobePhotos)
  const metadataSupported = Boolean(supported && bridge?.getSharedWardrobePhotoInbox)
  const legacy = supported && !metadataSupported
  const [revision, setRevision] = useState(0)
  const [snapshot, setSnapshot] = useState<InboxSnapshot | null>(null)
  const legacyUrls = useRef<string[]>([])
  const thumbnailCache = useRef<{ token: string; byId: Record<string, string> } | null>(null)
  const [thumbnailState, setThumbnailState] = useState<{ token: string; byId: Record<string, string> } | null>(null)
  useSyncExternalStore(subscribeSharedPhotoState, getSharedPhotoStateRevision)
  // 표시 상태와 메모리 캐시는 현재 로그인 토큰에서만 유효하다.
  if (snapshot && snapshot.token !== token) setSnapshot(null)
  if (thumbnailState && thumbnailState.token !== token) setThumbnailState(null)
  const refresh = useCallback(() => { setRevision((value) => value + 1) }, [])

  useEffect(() => () => {
    legacyUrls.current.forEach((url) => URL.revokeObjectURL(url))
    legacyUrls.current = []
    thumbnailCache.current = null
  }, [token])

  useEffect(() => {
    if (!enabled || !supported) return
    const onShared = () => {
      if (legacy) markLegacySharedPhotosPending()
      refresh()
    }
    window.addEventListener(SHARED_PHOTOS_EVENT, onShared)
    window.addEventListener('closet:native-app-active', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(SHARED_PHOTOS_EVENT, onShared)
      window.removeEventListener('closet:native-app-active', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [enabled, supported, legacy, refresh])

  useEffect(() => {
    if (enabled && legacy && requested) markLegacySharedPhotosPending()
  }, [enabled, legacy, requested])

  useEffect(() => {
    if (!enabled || !supported || !token || (legacy && !allowLegacyRead)) return
    const controller = new AbortController()
    const { signal } = controller

    const load = async () => {
      try {
        let cleanupError: string | undefined
        try { await flushFinalizedSharedPhotos(token) } catch {
          // 저장 결과는 바꾸지 않지만 정리 실패를 알려서 유령 원본을 재분석하지 않고 정리만 재시도할 수 있다.
          cleanupError = '완료한 공유 사진의 원본을 정리하지 못했어요. 다시 시도해주세요.'
        }
        signal.throwIfAborted()
        if (token !== getAccessToken()) return
        if (metadataSupported && bridge?.getSharedWardrobePhotoInbox) {
          const result = await bridge.getSharedWardrobePhotoInbox(signal)
          if (signal.aborted || token !== getAccessToken()) return
          const seen = new Set<string>()
          let invalidCount = 0
          const photos = result.photos.filter((photo) => {
            if (!isSharedPhotoSummary(photo)) { invalidCount += 1; return false }
            if (seen.has(photo.shareId)) return false
            seen.add(photo.shareId)
            return true
          })
          setSnapshot({ token, revision, photos, error: cleanupError ?? (invalidCount ? '일부 공유 사진을 읽지 못했어요. 다시 시도해주세요.' : undefined) })
        } else {
          const { entries, skippedCount } = await readSharedWardrobePhotoFiles(token, signal)
          if (signal.aborted || token !== getAccessToken()) return
          const photos = entries.map((entry) => entry.summary)
          if (skippedCount) markLegacySharedPhotosPending()
          else setLegacySharedPhotoIds(token, photos.map((photo) => photo.shareId))
          const legacyThumbnails = Object.fromEntries(entries.map((entry) => [entry.summary.shareId, URL.createObjectURL(entry.file)]))
          legacyUrls.current.forEach((url) => URL.revokeObjectURL(url))
          legacyUrls.current = Object.values(legacyThumbnails)
          setSnapshot({
            token, revision, photos,
            legacyFiles: new Map(entries.map((entry) => [entry.summary.shareId, entry.file])),
            legacyThumbnails,
            error: cleanupError ?? (skippedCount ? '일부 공유 사진을 읽지 못했어요. 다시 시도해주세요.' : undefined),
          })
        }
      } catch {
        if (!signal.aborted && token === getAccessToken()) {
          setSnapshot((previous) => ({
            token, revision,
            photos: previous?.token === token ? previous.photos : [],
            legacyFiles: previous?.token === token ? previous.legacyFiles : undefined,
            legacyThumbnails: previous?.token === token ? previous.legacyThumbnails : undefined,
            error: '공유 사진을 불러오지 못했어요. 다시 시도해주세요.',
          }))
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [enabled, supported, token, legacy, allowLegacyRead, metadataSupported, bridge, revision])

  // 원본 정리를 기다리지 않고 현재 분석 중이거나 저장한 ID만 표시 대상에서 즉시 빼고, 취소한 ID는 다시 선택한다.
  const current = token && snapshot?.token === token ? snapshot : null
  const photos = token ? (current?.photos ?? []).filter((photo) => isSharedPhotoAvailable(token, photo.shareId)) : []
  const thumbnailIdsKey = photos.slice(0, previewLimit).map((photo) => photo.shareId).join(',')

  useEffect(() => {
    if (!enabled || !token || !metadataSupported || !bridge?.getSharedWardrobePhotoThumbnails) return
    const controller = new AbortController()
    const { signal } = controller
    const read = bridge.getSharedWardrobePhotoThumbnails
    if (thumbnailCache.current?.token !== token) thumbnailCache.current = { token, byId: {} }
    const cache = thumbnailCache.current
    const requestedIds = thumbnailIdsKey ? thumbnailIdsKey.split(',') : []
    const allowed = new Set(requestedIds)
    for (const id of Object.keys(cache.byId)) {
      if (!allowed.has(id)) delete cache.byId[id]
    }
    const ids = requestedIds.filter((id) => !cache.byId[id])

    const load = async () => {
      // 선택·등록으로 표시 대상에서 빠진 썸네일도 메모리에서 제거한다.
      await Promise.resolve()
      if (signal.aborted) return
      setThumbnailState({ token, byId: { ...cache.byId } })
      for (let offset = 0; offset < ids.length; offset += 12) {
        const batch = ids.slice(offset, offset + 12)
        try {
          const { photos: thumbnails } = await read(batch, signal)
          if (signal.aborted || token !== getAccessToken()) return
          const expected = new Set(batch)
          for (const photo of thumbnails) {
            if (!expected.has(photo.shareId) || typeof photo.thumbnailDataUrl !== 'string' ||
                photo.thumbnailDataUrl.length > 512 * 1024 ||
                !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo.thumbnailDataUrl)) continue
            cache.byId[photo.shareId] = photo.thumbnailDataUrl
          }
          setThumbnailState({ token, byId: { ...cache.byId } })
        } catch {
          // 개별 썸네일 조회에 실패해도 메타데이터·사진 선택은 유지한다.
          if (signal.aborted || token !== getAccessToken()) return
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [enabled, token, metadataSupported, thumbnailIdsKey, bridge, revision])

  const thumbnails = legacy ? current?.legacyThumbnails ?? EMPTY_THUMBNAILS
    : thumbnailState?.token === token ? thumbnailState?.byId ?? EMPTY_THUMBNAILS : EMPTY_THUMBNAILS

  return {
    supported, metadataSupported, photos, thumbnails, legacyFiles: current?.legacyFiles,
    hasLegacySignal: legacy && (requested || hasLegacySharedPhotos(token)),
    isLoading: enabled && supported && (!legacy || allowLegacyRead) && current?.revision !== revision,
    error: current?.error,
    refresh,
    token,
  }
}
