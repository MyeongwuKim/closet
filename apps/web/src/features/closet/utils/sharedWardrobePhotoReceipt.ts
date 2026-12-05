import { getAccessToken } from '../../../lib/auth'

export interface SharedWardrobePhotoReference {
  accessToken: string
  id: string
}

/** 사진 자르기에서 받은 파일 순서와 네이티브 ID 순서를 연결한다. */
export interface SharedWardrobePhotoReceipt {
  accessToken: string
  ids: string[]
}

interface SharedPhotoSession {
  accessToken: string
  active: Set<string>
  finalized: Set<string>
  pendingAck: Set<string>
}

/** 분석 중·취소·저장을 구분한다. 원본은 저장 완료 또는 명시적 삭제 전까지 네이티브에 남는다. */
let session: SharedPhotoSession | null = null
let revision = 0
const listeners = new Set<() => void>()

function notifySharedPhotoState() {
  revision += 1
  listeners.forEach((listener) => listener())
}

/** 원본의 활성·저장·복구 상태가 바뀌면 수집함과 옷장 안내의 대기 개수를 갱신한다. */
export function subscribeSharedPhotoState(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function getSharedPhotoStateRevision() { return revision }

function getSession(accessToken: string): SharedPhotoSession {
  if (session?.accessToken !== accessToken) {
    session = { accessToken, active: new Set(), finalized: new Set(), pendingAck: new Set() }
  }
  return session
}

/** 수집함에서 다시 선택할 수 있는 원본이다. 사용자가 취소해 미룬 원본은 다시 선택할 수 있다. */
export function isSharedPhotoAvailable(accessToken: string, id: string) {
  const state = getSession(accessToken)
  return !state.active.has(id) && !state.finalized.has(id)
}

export function reserveSharedPhoto(reference: SharedWardrobePhotoReference) {
  if (reference.accessToken !== getAccessToken()) return
  const state = getSession(reference.accessToken)
  state.active.add(reference.id)
  notifySharedPhotoState()
}

/** 등록 취소·세션 정리는 원본을 지우지 않고 수집함에서 다시 선택할 수 있게 한다. */
export function deferSharedPhoto(reference: SharedWardrobePhotoReference) {
  if (reference.accessToken !== getAccessToken()) return
  const state = getSession(reference.accessToken)
  state.active.delete(reference.id)
  notifySharedPhotoState()
}

/** 로그인 세션을 정리할 때 웹 임시 상태만 비운다. 네이티브 대기 파일은 삭제하지 않는다. */
export function resetSharedPhotoSession() {
  session = null
  notifySharedPhotoState()
}

/** 원본 정리의 응답만 실패한 ID를 재시도한다. 저장이나 분석은 반복하지 않는다. */
export async function flushFinalizedSharedPhotos(accessToken: string) {
  if (getAccessToken() !== accessToken) return
  const acknowledge = window.ClosetNative?.acknowledgeSharedWardrobePhotos
  if (!acknowledge) return
  const pending = getSession(accessToken).pendingAck
  const ids = Array.from(pending)
  for (let offset = 0; offset < ids.length; offset += 40) {
    if (getAccessToken() !== accessToken) return
    const batch = ids.slice(offset, offset + 40)
    await acknowledge(batch)
    batch.forEach((id) => pending.delete(id))
  }
}

/** 실제 옷 저장 성공 또는 명시적인 원본 삭제를 확인한 ID만 네이티브 대기함에서 제거한다. */
export async function finalizeSharedPhotos(references: SharedWardrobePhotoReference[]) {
  const accessToken = getAccessToken()
  if (!accessToken) return
  const state = getSession(accessToken)
  for (const reference of references) {
    if (reference.accessToken !== accessToken) continue
    state.active.delete(reference.id)
    state.finalized.add(reference.id)
    state.pendingAck.add(reference.id)
  }
  notifySharedPhotoState()
  await flushFinalizedSharedPhotos(accessToken)
}
