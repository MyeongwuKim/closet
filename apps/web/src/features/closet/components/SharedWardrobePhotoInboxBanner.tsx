import { ChevronRight, Image } from 'lucide-react'
import type { NativeSharedWardrobePhotoSummary } from '../../../native-bridge'

interface Props {
  photos: NativeSharedWardrobePhotoSummary[]
  thumbnails: Record<string, string>
  hasLegacySignal: boolean
  error?: string
  onOpen: () => void
}

/** 옷장 수집함의 대기 개수와 최대 세 장의 미리보기만 보여준다. 등록이나 분석은 시작하지 않는다. */
export function SharedWardrobePhotoInboxBanner({ photos, thumbnails, hasLegacySignal, error, onOpen }: Props) {
  if (!photos.length && !hasLegacySignal && !error) return null

  return (
    <section aria-label="공유 사진 수집함" className="mt-3 flex flex-col gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-ink sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-base font-bold tracking-tight">
          {photos.length ? `담아둔 사진이 ${photos.length}장 있어요` : error ? '공유 사진을 불러오지 못했어요' : '공유 사진을 확인해보세요'}
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">원하는 사진을 골라 옷장에 등록해보세요.</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        {photos.length > 0 && <div className="flex min-w-0 items-center gap-1.5" aria-hidden="true">
          {photos.slice(0, 3).map((photo) => (
            <span key={photo.shareId} className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-canvas">
              {thumbnails[photo.shareId]
                ? <img src={thumbnails[photo.shareId]} alt="" className="size-full object-cover" />
                : <Image size={17} strokeWidth={1.6} className="text-muted" />}
            </span>
          ))}
          {photos.length > 3 && <span className="shrink-0 text-xs font-bold tabular-nums text-muted">+{photos.length - 3}</span>}
        </div>}
        <button type="button" onClick={onOpen} className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-bold text-accent hover:bg-sage focus-visible:outline-2 focus-visible:outline-accent">
          확인하기 <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
