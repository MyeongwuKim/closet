import type { ReactNode } from 'react'
import { CloudSun, Palette, Shirt, Sparkles } from 'lucide-react'

export function RecommendationIllustration() {
  return (
    <div aria-hidden="true" className="flex min-h-24 w-full items-center justify-center rounded-2xl bg-canvas py-[clamp(1rem,6dvh,3.5rem)]">
      <span className="-rotate-12 rounded-2xl border border-line bg-sage p-4"><CloudSun size={30} /></span>
      <span className="relative z-10 -mx-2 -translate-y-2 rounded-2xl border border-line bg-surface p-5 shadow-sm"><Shirt size={40} /></span>
      <span className="rotate-12 rounded-2xl border border-line bg-brand-secondary-soft p-4"><Palette size={30} /></span>
    </div>
  )
}

export function RecommendationAssistantMessage({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="ai-recommendation-chat-enter flex items-start gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sage text-ink">
        <Sparkles size={15} />
      </span>
      <div className="max-w-[84%] rounded-2xl rounded-tl-md border border-line bg-surface px-3.5 py-3 text-xs leading-5 shadow-[0_4px_14px_rgba(27,27,24,0.04)]">
        {children}
      </div>
    </div>
  )
}

interface RecommendationQuickReplyProps {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  secondary?: boolean
  delayMs?: number
  option?: 'weather' | 'season'
}

export function RecommendationQuickReply({
  children,
  onClick,
  disabled,
  secondary,
  delayMs = 0,
  option,
}: RecommendationQuickReplyProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{ animationDelay: `${delayMs}ms` }}
      className={`ai-recommendation-chat-enter border px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 ${
        option === 'weather'
          ? 'col-span-2 flex min-h-12 items-center justify-center gap-2 rounded-xl border-line bg-sage'
          : option === 'season'
            ? 'flex min-h-[clamp(5rem,12dvh,7rem)] flex-col items-center justify-center gap-2 rounded-2xl border-line bg-canvas only:col-span-2'
            : secondary
              ? 'rounded-full border-transparent bg-canvas text-muted hover:text-ink'
              : 'rounded-full border-line bg-surface text-ink hover:border-ink'
      }`}
    >
      {children}
    </button>
  )
}
