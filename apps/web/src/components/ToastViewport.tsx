import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { TOAST_DURATION_MS, useUiStore } from '../stores/useUiStore'

const toastStyles = {
  info: {
    icon: Info,
    className: 'bg-sage text-ink',
  },
  success: {
    icon: CheckCircle2,
    className: 'bg-success-soft text-success',
  },
  error: {
    icon: XCircle,
    className: 'bg-danger-soft text-danger',
  },
}

export function ToastViewport() {
  const toasts = useUiStore((state) => state.toasts)
  const dismissToast = useUiStore((state) => state.dismissToast)

  return (
    <div
      className="pointer-events-none fixed inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-[200] mx-auto grid max-w-[360px] gap-2 md:right-6 md:left-auto md:mx-0 md:w-[min(360px,calc(100vw-48px))]"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const style = toastStyles[toast.variant]
        const Icon = style.icon

        return (
          <div
            className={`${toast.isLeaving ? 'toast-leave' : 'toast-enter'} pointer-events-auto relative flex overflow-hidden items-center gap-2.5 rounded-[16px] bg-ink py-1.5 pr-1.5 pl-3 text-surface shadow-lg`}
            data-variant={toast.variant}
            role={toast.variant === 'error' ? 'alert' : 'status'}
            key={toast.id}
          >
            {toast.variant === 'success' && (
              <span aria-hidden="true" className="toast-remaining absolute inset-x-0 bottom-0 h-0.5 origin-left bg-surface/50"
                style={{ animationDuration: `${TOAST_DURATION_MS}ms` }} />
            )}
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${style.className}`} aria-hidden="true">
              <Icon size={18} strokeWidth={2} />
            </span>
            <p className="min-w-0 flex-1 py-2 text-[13px] font-medium leading-5 [overflow-wrap:anywhere]">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="grid size-11 shrink-0 place-items-center rounded-full text-surface/70 hover:bg-surface/10 hover:text-surface focus-visible:outline-surface"
              aria-label="알림 닫기"
            >
              <X size={20} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
