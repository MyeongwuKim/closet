import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { dragPhotoCrop, isFullPhoto, zoomPhotoCrop, type CropHandle, type PhotoCrop, type PhotoPoint } from '../utils/wardrobePhotoCrop'

type Gesture = { type: 'drag'; start: PhotoPoint; handle: CropHandle; crop: PhotoCrop; photo: PhotoCrop; direction: 1 | -1 }
  | { type: 'pinch'; center: PhotoPoint; distance: number; anchor: PhotoPoint; crop: PhotoCrop; photo: PhotoCrop }

/** 손잡이를 잡으면 그 순간의 화면 좌표를 유지하고, 조작을 멈추면 선택 범위에 다시 맞춘다. */
type CropView = 'original' | 'preview' | { fixedPhoto: PhotoCrop }

function pinchPosition(points: Map<number, PhotoPoint>) {
  const [first, second] = [...points.values()]
  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  }
}

/** 손잡이 드래그와 두 손가락 핀치를 원본 좌표로 변환하고, 조작이 끝나면 잘린 영역을 중앙에 맞춘다. */
export function useWardrobeCropGesture(crop: PhotoCrop, onChange: (crop: PhotoCrop) => void) {
  const [view, setView] = useState<CropView>(() => isFullPhoto(crop) ? 'original' : 'preview')
  const preview = view === 'preview' && !isFullPhoto(crop)
  const [isInteracting, setIsInteracting] = useState(false)
  const pointers = useRef(new Map<number, PhotoPoint>())
  const gesture = useRef<Gesture | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const showEditor = () => {
    window.clearTimeout(timer.current)
    setView('original')
  }

  const schedulePreview = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setView('preview'), 900)
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  const start = (event: PointerEvent<HTMLDivElement>, image: HTMLImageElement) => {
    if (event.button !== 0 || event.pointerType === 'mouse' && pointers.current.size > 0 || pointers.current.size >= 2) return
    // 중앙 정렬 애니메이션 도중에도 화면에서 실제로 누른 위치를 기준으로 삼는다.
    const bounds = event.currentTarget.getBoundingClientRect()
    const rect = image.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const photo = { x: rect.left - bounds.left, y: rect.top - bounds.top, width: rect.width, height: rect.height }
    event.currentTarget.setPointerCapture(event.pointerId)
    const position = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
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
      setView('preview')
      return
    }

    const target = (event.target as Element).closest<HTMLElement>('[data-crop-handle]')
    const handle = (target?.dataset.cropHandle ?? 'move') as CropHandle
    // 사진을 밀 때만 원본의 선택 좌표가 반대로 이동한다. 손잡이는 항상 손끝을 따라간다.
    const pan = preview && handle === 'move'
    if (!pan) setView({ fixedPhoto: photo })
    gesture.current = { type: 'drag', start: position, handle, crop, photo, direction: pan ? -1 : 1 }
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
    setView('preview')
  }

  const nudge = (handle: CropHandle, delta: PhotoPoint) => {
    // 키보드로 범위를 맞추는 동안 초점을 받은 손잡이를 유지한다.
    showEditor()
    onChange(dragPhotoCrop(crop, handle, delta))
  }

  const fixedPhoto = typeof view === 'object' && !isFullPhoto(crop) ? view.fixedPhoto : null
  return { preview, fixedPhoto, isInteracting, start, move, end, zoom, nudge, showEditor }
}
