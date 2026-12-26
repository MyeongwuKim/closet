import { RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import { PageTitle } from '../../../components/PageTitle'
import { useOutfitComposer } from '../contexts/OutfitComposerContext'

/** 코디 편집 화면의 선택 개수를 보여주고, 종료 확인과 전체 아이템 해제, 플래너 코디의 정보 입력을 제공한다. */
export function OutfitComposerHeader({ onOpenInfo, isInfoDisabled }: { onOpenInfo?: () => void; isInfoDisabled?: boolean }) {
  const {
    selectedItems,
    requestClose,
    reset,
  } = useOutfitComposer()
  const selectedCount = selectedItems.length
  return (
    <header className="shrink-0 border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-[min(0.75rem,3vw)] px-[min(0.75rem,3vw)] sm:min-h-18 sm:px-6">
        <button
          type="button"
          onClick={requestClose}
          className="flex size-[clamp(44px,2.75rem,52px)] shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface"
          aria-label="코디 만들기 닫기"
          title="닫기"
        >
          <X size={21} strokeWidth={1.8} />
        </button>
        <div className="min-w-0 flex-1 [&_.truncate]:whitespace-normal [&_.truncate]:break-keep">
          <PageTitle
            title="새 코디 만들기"
            description={`선택한 아이템 ${selectedCount}개`}
            compact
          />
        </div>
        {onOpenInfo && <button type="button" onClick={onOpenInfo} disabled={isInfoDisabled}
          className="flex size-[clamp(44px,2.75rem,52px)] shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface disabled:opacity-40"
          aria-label="스타일 · 계절 설정" title="스타일 · 계절 설정">
          <SlidersHorizontal size={18} aria-hidden="true" />
        </button>}
        <button
          type="button"
          onClick={reset}
          disabled={selectedCount === 0}
          className="flex size-[clamp(44px,2.75rem,52px)] shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-accent/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          aria-label="선택한 아이템 모두 해제"
          title="아이템 모두 해제"
        >
          <RotateCcw size={17} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  )
}
