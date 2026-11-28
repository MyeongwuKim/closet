import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { dragPhotoCrop, isFullPhoto, zoomPhotoCrop, type CropHandle, type PhotoCrop, type PhotoPoint } from '../utils/wardrobePhotoCrop'

type Gesture = { type: 'drag'; start: PhotoPoint; handle: CropHandle; crop: PhotoCrop; photo: PhotoCrop; direction: 1 | -1 }
  | { type: 'pinch'; center: PhotoPoint; distance: number; anchor: PhotoPoint; crop: PhotoCrop; photo: PhotoCrop }

function pinchPosition(points: Map<number, PhotoPoint>) {
  const [first, second] = [...points.values()]
  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  }
}

/** 손잡이 드래그와 두 손가락 핀치를 원본 좌표로 변환하고, 조작이 끝나면 잘린 영역을 중앙에 맞춘다. */
export function useWardrobeCropGesture(crop: PhotoCrop, onChange: (crop: PhotoCrop) => void) {
  const [preview, setPreview] = useState(() => !isFullPhoto(crop))
  const [isInteracting, setIsInteracting] = useState(false)
  const pointers = useRef(new Map<number, PhotoPoint>())
  const gesture = useRef<Gesture | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const showEditor = () => {
    window.clearTimeout(timer.current)
    setPreview(false)
  }

  const schedulePreview = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPreview(true), 900)
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  const start = (event: PointerEvent<HTMLDivElement>, photo: PhotoCrop) => {
    if (event.button !== 0 || event.pointerType === 'mouse' && pointers.current.size > 0 || pointers.current.size >= 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const position = point(event)
    pointers.current.set(event.pointerId, position)
    setIsInteracting(true)
    window.clearTimeout(timer.current)

    if (pointers.current.size === 2) {
      const pinch = pinchPosition(pointers.current)
      const { center } = pinch
      const anchor = {
        x: Math.min(1, Math.max(0, ((center.x - photo.x) / photo.width - crop.x) / crop.width)),
        y: Math.min(1, Math.max(0, ((center.y - photo.y) / photo.height - crop.y) / crop.height)),
      }
      gesture.current = { type: 'pinch', ...pinch, anchor, crop, photo }
      setPreview(true)
      return
    }

    // 초기화나 100% 축소 뒤 첫 드래그에는 이전 미리보기 상태를 사용하지 않는다.
    if (isFullPhoto(crop)) setPreview(false)
    const target = (event.target as Element).closest<HTMLElement>('[data-crop-handle]')
    const handle = (target?.dataset.cropHandle ?? 'move') as CropHandle
    gesture.current = { type: 'drag', start: position, handle, crop, photo, direction: preview && !isFullPhoto(crop) ? -1 : 1 }
  }

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return
    const position = point(event)
    pointers.current.set(event.pointerId, position)
    const active = gesture.current

    if (active.type === 'pinch') {
      const { center, distance } = pinchPosition(pointers.current)
      onChange(zoomPhotoCrop(active.crop, Math.max(1, distance) / Math.max(1, active.distance), active.anchor, {
        x: (center.x - active.center.x) / active.photo.width,
        y: (center.y - active.center.y) / active.photo.height,
      }))
    } else {
      onChange(dragPhotoCrop(active.crop, active.handle, {
        x: active.direction * (position.x - active.start.x) / active.photo.width,
        y: active.direction * (position.y - active.start.y) / active.photo.height,
      }))
    }
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return
    const wasPinch = gesture.current?.type === 'pinch'
    gesture.current = null
    if (pointers.current.size > 0) return
    setIsInteracting(false)
    if (!wasPinch) schedulePreview()
  }

  const zoom = (factor: number) => {
    window.clearTimeout(timer.current)
    onChange(zoomPhotoCrop(crop, factor))
    setPreview(true)
  }

  const nudge = (handle: CropHandle, delta: PhotoPoint) => {
    // 키보드로 범위를 맞추는 동안 초점을 받은 손잡이를 유지한다.
    showEditor()
    onChange(dragPhotoCrop(crop, handle, delta))
  }

  return { preview: preview && !isFullPhoto(crop), isInteracting, start, move, end, zoom, nudge, showEditor }
}
