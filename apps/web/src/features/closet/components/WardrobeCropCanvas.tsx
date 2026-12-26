import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useWardrobeCropGesture } from '../hooks/useWardrobeCropGesture'
import { fitPhoto, FULL_PHOTO, isFullPhoto, keepCropInView, MAX_CROP_ZOOM, type CropHandle, type PhotoCrop } from '../utils/wardrobePhotoCrop'

const cropHandles = [
  ['nw', '왼쪽 위', 'top-0 left-0 cursor-nwse-resize', 'translate-x-[40%] translate-y-[40%] rounded-tl border-t-4 border-l-4'],
  ['n', '위', 'top-0 left-1/2 cursor-ns-resize', 'h-1 w-6'],
  ['ne', '오른쪽 위', 'top-0 left-full cursor-nesw-resize', '-translate-x-[40%] translate-y-[40%] rounded-tr border-t-4 border-r-4'],
  ['w', '왼쪽', 'top-1/2 left-0 cursor-ew-resize', 'h-6 w-1'],
  ['e', '오른쪽', 'top-1/2 left-full cursor-ew-resize', 'h-6 w-1'],
  ['sw', '왼쪽 아래', 'top-full left-0 cursor-nesw-resize', 'translate-x-[40%] -translate-y-[40%] rounded-bl border-b-4 border-l-4'],
  ['s', '아래', 'top-full left-1/2 cursor-ns-resize', 'h-1 w-6'],
  ['se', '오른쪽 아래', 'top-full left-full cursor-nwse-resize', '-translate-x-[40%] -translate-y-[40%] rounded-br border-b-4 border-r-4'],
] as const
const arrowDeltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const

interface WardrobeCropCanvasProps {
  file: File
  crop: PhotoCrop
  onChange: (crop: PhotoCrop) => void
}

/** 선택 범위를 중앙에 맞춘 뒤에도 모서리와 변의 손잡이를 유지해 원본에서 계속 자를 수 있게 한다. */
export function WardrobeCropCanvas({ file, crop, onChange }: WardrobeCropCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [source, setSource] = useState<{ url: string; width: number; height: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const gesture = useWardrobeCropGesture(crop, onChange)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setViewport({ width, height })
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const photo = new Image()
    let active = true
    let decoded = false
    photo.src = url
    void photo.decode().then(() => {
      if (active) setSource({ url, width: photo.naturalWidth, height: photo.naturalHeight })
    }, () => { if (active) setFailed(true) }).finally(() => {
      decoded = true
      if (!active) URL.revokeObjectURL(url)
    })
    return () => {
      active = false
      if (decoded) URL.revokeObjectURL(url)
    }
  }, [file])

  const photo = source && viewport.width > 0 && viewport.height > 0
    ? gesture.fixedPhoto
      ? keepCropInView(viewport, gesture.fixedPhoto, crop)
      : fitPhoto(viewport, source, gesture.preview ? crop : FULL_PHOTO)
    : null
  const zoom = 1 / Math.max(crop.width, crop.height)
  const frame = photo && { left: photo.x + photo.width * crop.x, top: photo.y + photo.height * crop.y, width: photo.width * crop.width, height: photo.height * crop.height }
  // 자동으로 중앙에 맞출 때만 애니메이션을 적용해 직접 조작할 때는 손잡이가 즉시 따라오게 한다.
  const movement = gesture.preview && !gesture.isInteracting
    ? 'motion-safe:transition-[left,top,width,height,clip-path] motion-safe:duration-300 motion-safe:ease-out'
    : ''

  return (
    <>
      <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-2xl bg-[#2f2721] p-5 sm:p-8">
        <div ref={canvasRef} data-crop-canvas data-preview={gesture.preview}
          className="relative min-h-0 min-w-0 flex-1 touch-none select-none"
          onPointerDown={(event) => { if (imageRef.current) gesture.start(event, imageRef.current) }}
          onPointerMove={gesture.move} onPointerUp={gesture.end} onPointerCancel={gesture.end} onLostPointerCapture={gesture.end}
          onKeyDown={(event) => {
            const delta = arrowDeltas[event.key as keyof typeof arrowDeltas]
            if (!delta) return
            event.preventDefault()
            const handle = (event.target as HTMLElement).dataset.cropHandle as CropHandle | undefined
            gesture.nudge(handle ?? 'move', { x: delta[0] * 0.02, y: delta[1] * 0.02 })
          }}>
          {source && photo && frame ? (
            <>
              <img ref={imageRef} src={source.url} alt="편집할 옷 사진" draggable={false} className={`pointer-events-none absolute max-w-none bg-surface ${movement}`}
                style={{ left: photo.x, top: photo.y, width: photo.width, height: photo.height,
                  clipPath: gesture.preview ? `inset(${crop.y * 100}% ${(1 - crop.x - crop.width) * 100}% ${(1 - crop.y - crop.height) * 100}% ${crop.x * 100}%)` : 'inset(0%)' }} />
              <div data-crop-frame style={frame} className={`absolute ring-1 ring-inset ring-white/85 ${movement} ${gesture.preview ? 'cursor-grab' : 'cursor-move shadow-[0_0_0_100vmax_rgb(32_25_20/55%)]'}`}>
                {(!gesture.preview || gesture.isInteracting) && (
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
                    {Array.from({ length: 9 }, (_, index) => <span key={index} className={`${index % 3 < 2 ? 'border-r' : ''} ${index < 6 ? 'border-b' : ''} border-white/45`} />)}
                  </div>
                )}
                {cropHandles.map(([handle, label, placement, mark]) => (
                  <button key={handle} type="button" data-crop-handle={handle} aria-label={`${label} 자르기 손잡이`}
                    className={`absolute ${placement} z-10 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white`}>
                    <span aria-hidden="true" className={`block drop-shadow-[0_0_2px_rgb(0_0_0/75%)] ${mark} ${handle.length === 2 ? 'size-5 border-white' : 'rounded-full bg-white'}`} />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p role="status" className="grid h-full place-items-center text-center text-sm text-stone-200">
              {failed ? '사진을 미리 볼 수 없어요.' : '사진을 여는 중…'}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3">
        <div className="flex items-center overflow-hidden rounded-xl border border-line bg-surface">
          <button type="button" aria-label="축소" disabled={!source || zoom <= 1.001} onClick={() => gesture.zoom(1 / 1.25)} className="grid size-11 place-items-center hover:bg-canvas disabled:opacity-35">
            <Minus size={18} aria-hidden="true" />
          </button>
          <output aria-label="확대 비율" className="min-w-14 border-x border-line px-2 text-center text-sm font-semibold tabular-nums">{Math.round(zoom * 100)}%</output>
          <button type="button" aria-label="확대" disabled={!source || Math.min(crop.width, crop.height) <= 1 / MAX_CROP_ZOOM + 0.0001} onClick={() => gesture.zoom(1.25)} className="grid size-11 place-items-center hover:bg-canvas disabled:opacity-35">
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        {gesture.preview ? (
          <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold text-accent hover:bg-sage" onClick={gesture.showEditor}>범위 다시 조정</button>
        ) : (
          <p className="text-xs text-muted">{isFullPhoto(crop) ? '손잡이를 끌거나 핀치로 확대하세요' : '선택한 영역으로 분석해요'}</p>
        )}
      </div>
    </>
  )
}
