import { MAX_CLOTHING_IMAGE_SIZE, SUPPORTED_CLOTHING_IMAGE_TYPES } from '../constants'
import type { SharedWardrobePhotoReference } from './sharedWardrobePhotoReceipt'

export interface PhotoSize { width: number; height: number }
export interface PhotoPoint { x: number; y: number }
/** 사진 좌상단을 기준으로 각 축을 0~1로 표시한다. */
export interface PhotoCrop extends PhotoSize, PhotoPoint {}
export type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export interface PreparedWardrobePhoto { file: File; originalFile?: File; sharedPhoto?: SharedWardrobePhotoReference }

export const FULL_PHOTO: PhotoCrop = { x: 0, y: 0, width: 1, height: 1 }
export const MAX_CROP_ZOOM = 8
const MIN_SIDE = 1 / MAX_CROP_ZOOM

export function isWardrobePhotoFile(file: File) {
  return file.size > 0 && file.size <= MAX_CLOTHING_IMAGE_SIZE &&
    SUPPORTED_CLOTHING_IMAGE_TYPES.some((type) => type === file.type)
}

export function isFullPhoto(crop: PhotoCrop) {
  return crop.width >= 0.9999 && crop.height >= 0.9999
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** 현재 프레임을 원본의 경계 안에서 옮기거나 손잡이 방향으로 늘인다. */
export function dragPhotoCrop(crop: PhotoCrop, handle: CropHandle, delta: PhotoPoint): PhotoCrop {
  if (handle === 'move') {
    return { ...crop, x: clamp(crop.x + delta.x, 0, 1 - crop.width), y: clamp(crop.y + delta.y, 0, 1 - crop.height) }
  }
  const right = crop.x + crop.width
  const bottom = crop.y + crop.height
  const x = handle.includes('w') ? clamp(crop.x + delta.x, 0, right - MIN_SIDE) : crop.x
  const y = handle.includes('n') ? clamp(crop.y + delta.y, 0, bottom - MIN_SIDE) : crop.y
  return {
    x, y,
    width: (handle.includes('e') ? clamp(right + delta.x, x + MIN_SIDE, 1) : right) - x,
    height: (handle.includes('s') ? clamp(bottom + delta.y, y + MIN_SIDE, 1) : bottom) - y,
  }
}

/** 종횡비를 유지하며 기준점 주위로 선택 영역을 축소하거나 확장한다. */
export function zoomPhotoCrop(crop: PhotoCrop, factor: number, anchor: PhotoPoint = { x: 0.5, y: 0.5 }, pan: PhotoPoint = { x: 0, y: 0 }): PhotoCrop {
  const scale = clamp(1 / factor, MIN_SIDE / Math.min(crop.width, crop.height), 1 / Math.max(crop.width, crop.height))
  const width = crop.width * scale
  const height = crop.height * scale
  return {
    x: clamp(crop.x + (crop.width - width) * anchor.x - pan.x, 0, 1 - width),
    y: clamp(crop.y + (crop.height - height) * anchor.y - pan.y, 0, 1 - height),
    width, height,
  }
}

/** 지정한 원본 영역이 중앙에 맞도록 전체 사진의 표시 좌표를 계산한다. */
export function fitPhoto(viewport: PhotoSize, source: PhotoSize, crop: PhotoCrop): PhotoCrop {
  const scale = Math.min(viewport.width / (source.width * crop.width), viewport.height / (source.height * crop.height))
  const width = source.width * scale
  const height = source.height * scale
  return { width, height, x: (viewport.width - width * crop.width) / 2 - width * crop.x, y: (viewport.height - height * crop.height) / 2 - height * crop.y }
}

/** 안으로 자를 때는 사진을 고정하고, 원본 쪽으로 넓힐 때는 경계가 화면을 넘어가는 만큼만 축소·이동한다. */
export function keepCropInView(viewport: PhotoSize, photo: PhotoCrop, crop: PhotoCrop): PhotoCrop {
  const scale = Math.min(1, viewport.width / (photo.width * crop.width), viewport.height / (photo.height * crop.height))
  const width = photo.width * scale
  const height = photo.height * scale
  const x = (photo.x - viewport.width / 2) * scale + viewport.width / 2
  const y = (photo.y - viewport.height / 2) * scale + viewport.height / 2
  return {
    width, height,
    x: clamp(x, -crop.x * width, viewport.width - (crop.x + crop.width) * width),
    y: clamp(y, -crop.y * height, viewport.height - (crop.y + crop.height) * height),
  }
}

/** 자르지 않은 파일은 재인코딩하지 않는다. 편집된 파일은 분석과 표시용으로 만들고 원본은 별도로 넘긴다. */
export async function prepareWardrobePhoto(file: File, crop: PhotoCrop, signal: AbortSignal): Promise<PreparedWardrobePhoto> {
  signal.throwIfAborted()
  if (isFullPhoto(crop)) return { file }

  const url = URL.createObjectURL(file)
  const image = new Image()
  const canvas = document.createElement('canvas')
  try {
    image.src = url
    await image.decode()
    signal.throwIfAborted()
    const sourceWidth = image.naturalWidth * crop.width
    const sourceHeight = image.naturalHeight * crop.height
    const mimeType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
    const context = canvas.getContext('2d')
    if (!context) throw new Error('사진을 편집하지 못했어요.')

    let scale = Math.min(1, 2048 / Math.max(sourceWidth, sourceHeight))
    // PNG 투명도를 유지하면서 분석과 업로드에서 허용하는 용량까지 낮춘다.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      canvas.width = Math.max(1, Math.round(sourceWidth * scale))
      canvas.height = Math.max(1, Math.round(sourceHeight * scale))
      context.drawImage(image, image.naturalWidth * crop.x, image.naturalHeight * crop.y, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, 0.92))
      signal.throwIfAborted()
      if (blob && blob.size <= MAX_CLOTHING_IMAGE_SIZE) {
        const name = `${file.name.replace(/\.[^.]+$/, '')}-crop.${mimeType === 'image/png' ? 'png' : 'jpg'}`
        return { file: new File([blob], name, { type: mimeType }), originalFile: file }
      }
      scale *= 0.7
    }
    throw new Error('자른 사진을 준비하지 못했어요.')
  } finally {
    canvas.width = canvas.height = 0
    URL.revokeObjectURL(url)
  }
}
