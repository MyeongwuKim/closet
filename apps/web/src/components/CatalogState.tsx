import type { ReactNode } from 'react'
import { LoaderCircle, RefreshCw, RotateCcw, WifiOff } from 'lucide-react'
import { WardrobeEmptyStateIllustration } from './WardrobeEmptyStateIllustration'

interface CatalogStateProps {
  variant: 'closet' | 'lookbook'
  title: string
  description: string
  onReset?: () => void
  children?: ReactNode
}

/** 첫 등록 안내와 조건에 맞는 결과가 없는 경우를 같은 배치로 표시한다. */
export function CatalogState({ variant, title, description, onReset, children }: CatalogStateProps) {
  return (
    <section className="mt-5 rounded-3xl border border-line bg-surface px-5 py-6 text-center sm:p-8">
      <WardrobeEmptyStateIllustration variant={variant} className="mx-auto size-24" />
      <h2 className="mt-3 text-lg font-bold break-keep wrap-anywhere">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 break-keep text-muted">{description}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2 empty:hidden">
        {children}
        {onReset && (
          <button type="button" onClick={onReset} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-accent">
            <RotateCcw size={16} aria-hidden="true" />검색·필터 초기화
          </button>
        )}
      </div>
    </section>
  )
}

/** 조회 실패 시 선택 조건은 유지하고 재요청 중에는 중복 시도를 막는다. */
export function CatalogLoadError({ title, pending, onRetry }: { title: string; pending: boolean; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-5 rounded-3xl border border-line bg-surface px-5 py-6 text-center sm:p-8">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-sage text-accent"><WifiOff size={22} aria-hidden="true" /></span>
      <h2 className="mt-3 text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted">연결을 확인하고 다시 시도해 주세요.</p>
      <button type="button" disabled={pending} onClick={onRetry}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-surface disabled:opacity-60">
        {pending ? <LoaderCircle size={16} aria-hidden="true" className="motion-safe:animate-spin" /> : <RefreshCw size={16} aria-hidden="true" />}
        {pending ? '다시 불러오는 중…' : '다시 시도'}
      </button>
    </div>
  )
}
