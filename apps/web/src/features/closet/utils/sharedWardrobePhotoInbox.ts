import { getAccessToken } from '../../../lib/auth'
import type { NativeSharedWardrobePhotoSummary } from '../../../native-bridge'
import { MAX_CLOTHING_IMAGE_SIZE } from '../constants'
import { createFileFromNativeWardrobePhoto } from './nativeWardrobePhoto'
import { isSharedPhotoAvailable } from './sharedWardrobePhotoReceipt'
import { isWardrobePhotoFile } from './wardrobePhotoCrop'

export const SHARED_PHOTOS_EVENT = 'closet:native-shared-wardrobe-photos'
const UUID_V4 = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
export const isSharedPhotoId = (id: unknown): id is string => typeof id === 'string' && UUID_V4.test(id)

/** 사진 목록이 구버전인 경우 원본을 미리 읽지 않고 공유 도착 여부만 현재 로그인 세션에 기억한다. */
let legacySignal: { token: string; ids: string[] | null } | null = null
export function markLegacySharedPhotosPending() {
  const token = getAccessToken()
  if (token) legacySignal = { token, ids: null }
}
export function resetLegacySharedPhotoSignal() { legacySignal = null }
export function setLegacySharedPhotoIds(token: string, ids: string[]) {
  if (getAccessToken() === token) legacySignal = { token, ids }
}
export function hasLegacySharedPhotos(token: string | null) {
  return Boolean(token && legacySignal?.token === token &&
    (legacySignal.ids === null || legacySignal.ids.some((id) => isSharedPhotoAvailable(token, id))))
}

export function isSharedPhotoSummary(photo: unknown): photo is NativeSharedWardrobePhotoSummary {
  if (!photo || typeof photo !== 'object') return false
  const value = photo as NativeSharedWardrobePhotoSummary
  return isSharedPhotoId(value.shareId) && typeof value.fileName === 'string' &&
    value.fileName.length > 0 && value.fileName.length <= 512 && IMAGE_TYPES.has(value.mimeType)
}

/** 사용자가 분석하기로 선택한 ID의 원본만 File로 변환한다. 구버전에서는 받은 원본 중 해당 ID만 사용한다. */
export async function readSharedWardrobePhotoFiles(token: string, signal: AbortSignal, ids?: string[]) {
  const read = window.ClosetNative?.getSharedWardrobePhotos
  if (!read || token !== getAccessToken()) throw new Error('공유 사진을 불러오지 못했어요.')
  const entries = new Map<string, { summary: NativeSharedWardrobePhotoSummary; file: File }>()
  const selected = ids ? new Set(ids) : null
  let invalidCount = 0
  const result = await read((photo) => {
    if (signal.aborted || token !== getAccessToken()) return
    if (!isSharedPhotoSummary(photo)) { invalidCount += 1; return }
    if (selected && !selected.has(photo.shareId)) return
    if (entries.has(photo.shareId) || !isSharedPhotoAvailable(token, photo.shareId)) return
    try {
      if (typeof photo.base64 !== 'string' || photo.base64.length > Math.ceil(MAX_CLOTHING_IMAGE_SIZE / 3) * 4 + 128) throw new Error()
      const file = createFileFromNativeWardrobePhoto(photo)
      if (!isWardrobePhotoFile(file)) throw new Error()
      entries.set(photo.shareId, {
        summary: { shareId: photo.shareId, fileName: photo.fileName, mimeType: photo.mimeType },
        file,
      })
    } catch {
      invalidCount += 1
    }
  }, signal, ids)
  signal.throwIfAborted()
  if (token !== getAccessToken() || result.status === 'cancelled') throw new Error('공유 사진 읽기를 중단했어요.')
  const ordered = ids ? ids.flatMap((id) => entries.get(id) ?? []) : [...entries.values()]
  return { entries: ordered, skippedCount: Math.max(ids ? ids.length - ordered.length : 0, invalidCount + result.skippedCount) }
}
