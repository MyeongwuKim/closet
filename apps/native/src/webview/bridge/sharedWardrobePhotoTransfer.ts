/** 기기 공유함의 로컬 경로는 네이티브 브리지 안에서만 사용하며 WebView에는 전달하지 않는다. */
export interface SharedWardrobePhoto {
  id: string
  uri: string
  mimeType: string
  fileName: string
}

const MAX_THUMBNAIL_BASE64 = Math.ceil((128 * 1024) / 3) * 4

/** 원본을 읽거나 로컬 경로를 노출하지 않고 대기함 표시용 메타데이터만 반환한다. */
export function getSharedWardrobePhotoMetadata(photos: SharedWardrobePhoto[]) {
  return photos.map(({ id, mimeType, fileName }) => ({ shareId: id, mimeType, fileName }))
}

/** 요청한 UUID만 선택한다. 이미 삭제된 ID는 읽지 않고 누락 개수로 전달한다. 이전 버전의 ID 생략 시 전체 대기 사진을 사용한다. */
export function selectSharedWardrobePhotoFiles(photos: SharedWardrobePhoto[], ids?: string[]) {
  if (ids === undefined) return { photos, skippedCount: 0 }
  const byId = new Map(photos.map(photo => [photo.id, photo]))
  const selected = [...new Set(ids)]
  const files = selected.flatMap(id => {
    const photo = byId.get(id)
    return photo ? [photo] : []
  })
  return { photos: files, skippedCount: selected.length - files.length }
}

/** 현재 보관된 UUID만 순차적으로 축소하고, 실패하거나 크기 한도를 넘은 미리보기는 제외한다. 원본은 변경하지 않는다. */
export async function collectSharedWardrobePhotoThumbnails(
  photos: SharedWardrobePhoto[],
  ids: string[],
  getThumbnail: (id: string) => Promise<string | null>,
) {
  const thumbnails: { shareId: string; thumbnailDataUrl: string }[] = []
  for (const photo of selectSharedWardrobePhotoFiles(photos, ids).photos) {
    try {
      const value = await getThumbnail(photo.id)
      const prefix = 'data:image/jpeg;base64,'
      if (!value?.startsWith(prefix)) continue
      const payload = value.slice(prefix.length)
      if (!payload || payload.length > MAX_THUMBNAIL_BASE64 || payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) continue
      thumbnails.push({ shareId: photo.id, thumbnailDataUrl: value })
    } catch {
      // 개별 썸네일 실패는 다른 사진 조회 및 원본 보관에 영향을 주지 않는다.
    }
  }
  return thumbnails
}
