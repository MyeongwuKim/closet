import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useWardrobeCropGesture } from '../hooks/useWardrobeCropGesture'
import { fitPhoto, FULL_PHOTO, isFullPhoto, MAX_CROP_ZOOM, type CropHandle, type PhotoCrop } from '../utils/wardrobePhotoCrop'

const cropHandles = [
  ['nw', '왼쪽 위', 'top-0 left-0'], ['n', '위', 'top-0 left-1/2'], ['ne', '오른쪽 위', 'top-0 left-full'],
  ['w', '왼쪽', 'top-1/2 left-0'], ['e', '오른쪽', 'top-1/2 left-full'],
  ['sw', '왼쪽 아래', 'top-full left-0'], ['s', '아래', 'top-full left-1/2'], ['se', '오른쪽 아래', 'top-full left-full'],
] as const
const arrowDeltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const

interface WardrobeCropCanvasProps {
  file: File
  crop: PhotoCrop
  onChange: (crop: PhotoCrop) => void
}

/** 편집 중에는 원본과 선택 경계를, 멈춘 뒤에는 같은 영역을 채운 사진을 보여준다. */
export function WardrobeCropCanvas({ file, crop, onChange }: WardrobeCropCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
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

  const full = source && viewport.width > 0 && viewport.height > 0 ? fitPhoto(viewport, source, FULL_PHOTO) : null
  const photo = source && full && gesture.preview ? fitPhoto(viewport, source, crop) : full
  const zoom = 1 / Math.max(crop.width, crop.height)
  const frame = photo && { left: photo.x + photo.width * crop.x, top: photo.y + photo.height * crop.y, width: photo.width * crop.width, height: photo.height * crop.height }
  // 자르기 손잡이를 다시 표시할 때 사진과 박스를 편집 좌표에 즉시 맞춘다.
  const movement = gesture.preview && !gesture.isInteracting
    ? 'motion-safe:transition-[left,top,width,height,clip-path] motion-safe:duration-300 motion-safe:ease-out'
    : ''

  return (
    <>
      <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-2xl bg-[#2f2721] p-5 sm:p-8">
        <div ref={canvasRef} data-crop-canvas data-preview={gesture.preview}
          className="relative min-h-0 min-w-0 flex-1 touch-none select-none"
          onPointerDown={(event) => { if (photo) gesture.start(event, photo) }}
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
              <img src={source.url} alt="편집할 옷 사진" draggable={false} className={`pointer-events-none absolute max-w-none bg-surface ${movement}`}
                style={{ left: photo.x, top: photo.y, width: photo.width, height: photo.height,
                  clipPath: gesture.preview ? `inset(${crop.y * 100}% ${(1 - crop.x - crop.width) * 100}% ${(1 - crop.y - crop.height) * 100}% ${crop.x * 100}%)` : 'inset(0%)' }} />
              <div data-crop-frame style={frame} className={`absolute ${movement} ${gesture.preview ? 'cursor-grab' : 'cursor-move border border-[#fff8e9] shadow-[0_0_0_100vmax_rgb(32_25_20/55%)]'}`}>
                {!gesture.preview && <>
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
                    {Array.from({ length: 9 }, (_, index) => <span key={index} className={`${index % 3 < 2 ? 'border-r' : ''} ${index < 6 ? 'border-b' : ''} border-white/45`} />)}
                  </div>
                  {cropHandles.map(([handle, label, placement]) => (
                    <button key={handle} type="button" data-crop-handle={handle} aria-label={`${label} 자르기 손잡이`}
                      className={`absolute ${placement} z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 cursor-crosshair place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-white`}>
                      <span aria-hidden="true" className={`block rounded-full bg-[#fff8e9] ring-1 ring-ink/60 ${handle.length === 2 ? 'size-3' : 'size-2.5'}`} />
                    </button>
                  ))}
                </>}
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
