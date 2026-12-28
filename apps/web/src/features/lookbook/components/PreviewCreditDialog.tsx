import { AiCreditHistory } from './AiCreditHistory'
import { useCreditRefillCountdown } from '../hooks/useCreditRefillCountdown'
import { formatCreditRefillTime } from '../utils/creditRefillTime'
import type { PreviewCredits } from '@closet/types'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { LoaderCircle, Sparkles, X } from 'lucide-react'
import { useMeQuery } from '../../settings/api/profileQueries'
import { useEarnPreviewCreditMutation, useNativeRewardSupport, usePreviewCreditsQuery } from '../api/previewCreditQueries'
import { usePreviewCreditDialogStore, type CreditDialogRequest } from '../stores/usePreviewCreditDialogStore'

/** 앱의 이미지 생성·코디 추천 진입점에서 사용권을 쓰기 전 수량을 확인하거나 부족하면 충전 방법을 고른다. 대기 시간과 광고 즉시 지급 중 선택하고 보상 후에는 원래 버튼으로 돌아간다. 계정이 바뀌거나 화면이 해제되면 대기 생성을 취소한다. */
export function PreviewCreditDialog() {
  const request = usePreviewCreditDialogStore((state) => state.request)
  const resolve = usePreviewCreditDialogStore((state) => state.resolve)
  const me = useMeQuery()
  useEffect(() => {
    if (request && me.data?.id !== request.ownerId) resolve(request.id, false)
    return () => { if (request) resolve(request.id, false) }
  }, [request, me.data?.id, resolve])
  if (!request || request.ownerId !== me.data?.id) return null
  return typeof request.purpose === 'object'
    ? <CreditConfirmation key={request.id} request={request} balance={request.purpose.confirmBalance} />
    : <PreviewCreditDialogContent key={request.id} request={request} />
}

/** 서버에서 받은 잔액과 충전 시각만 표시한다. 충전식 지갑과 일일 무료 사용권의 잔액 기준이 다르다. */
function CreditBalance({ credits, waitSeconds, showRewards }: {
  credits: PreviewCredits
  waitSeconds: number | null
  showRewards: boolean
}) {
  const { capacity, totalRemaining, adRewardsRemaining } = credits
  return (
    <dl className="mt-2 space-y-2 rounded-2xl bg-canvas px-4 py-3 text-sm tabular-nums">
      <div className="grid grid-cols-[1fr_auto] items-center gap-2 font-semibold">
        <dt>남은 사용권</dt>
        <dd className="text-xl font-bold text-accent">{capacity ? `${totalRemaining}/${capacity}` : `${totalRemaining}회`}</dd>
        {capacity ? (
          <dd aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-sage">
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, totalRemaining / capacity * 100)}%` }} />
          </dd>
        ) : null}
      </div>
      {!capacity && (
        <div className="flex justify-between gap-2 text-xs text-muted">
          <dt>잔액 구성</dt><dd>무료 {credits.freeRemaining}회 · 광고 {credits.rewardRemaining}회</dd>
        </div>
      )}
      {capacity && totalRemaining >= capacity ? (
        <div className="flex justify-between gap-2 text-xs text-muted"><dt>충전 상태</dt><dd>충전 완료</dd></div>
      ) : totalRemaining > 0 && waitSeconds !== null && (
        <div className="flex justify-between gap-2 text-xs text-muted">
          <dt>{capacity ? '다음 충전' : '무료 사용권 초기화'}</dt>
          <dd>{waitSeconds > 0 ? `${formatCreditRefillTime(waitSeconds)} 후` : '확인 중…'}</dd>
        </div>
      )}
      {showRewards && adRewardsRemaining != null && (
        <div className="flex justify-between gap-2 text-xs text-muted"><dt>오늘 남은 광고 보상</dt><dd>{adRewardsRemaining}회</dd></div>
      )}
    </dl>
  )
}

/** 취소에 먼저 초점을 두고 Escape와 Tab은 현재 사용권 창에서만 처리한다. */
function useCreditDialogFocus(request: CreditDialogRequest) {
  const resolve = usePreviewCreditDialogStore((state) => state.resolve)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const close = () => resolve(request.id, false)
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); resolve(request.id, false) }
      if (event.key !== 'Tab') return
      const elements = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])]
      const first = elements[0]; const last = elements.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => { window.removeEventListener('keydown', onKeyDown, true); previousFocus?.focus() }
  }, [request.id, resolve])
  return { dialogRef, closeRef, close }
}

function CreditConfirmation({ request, balance }: { request: CreditDialogRequest; balance: number }) {
  const resolve = usePreviewCreditDialogStore((state) => state.resolve)
  const { dialogRef, closeRef, close } = useCreditDialogFocus(request)
  const preview = request.kind === 'preview'
  return createPortal(
    <div className="option-picker-backdrop fixed inset-0 z-[200] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
      onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="credit-confirm-title" aria-describedby="credit-confirm-cost"
        className="option-picker-enter max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl bg-surface p-5 shadow-2xl">
        <h2 id="credit-confirm-title" className="text-lg font-semibold text-ink">{preview ? 'AI 룩북을 만들까요?' : 'AI 코디 추천을 받을까요?'}</h2>
        <div id="credit-confirm-cost">
          <p className="mt-1 text-sm text-muted">AI 사용권 1개를 사용해요.</p>
          <p className="mt-4 rounded-xl bg-canvas px-3 py-3 text-center text-sm font-semibold text-ink tabular-nums">
            보유 {balance}개 → 사용 후 {balance - 1}개
          </p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 text-sm font-bold">
          <button ref={closeRef} type="button" onClick={close} className="min-h-12 rounded-xl border border-line text-ink">취소</button>
          <button type="button" onClick={() => resolve(request.id, true)} className="min-h-12 rounded-xl bg-accent text-white">
            {preview ? '만들기' : '추천받기'}
          </button>
        </div>
      </div>
    </div>, document.body,
  )
}

function PreviewCreditDialogContent({ request }: { request: CreditDialogRequest }) {
  const resolve = usePreviewCreditDialogStore((state) => state.resolve)
  const isInfo = request.purpose === 'info'
  const credits = usePreviewCreditsQuery(true, request.kind)
  const usesWallet = Boolean(credits.data?.capacity)
  const creditLabel = 'AI 사용권'
  const waitSeconds = useCreditRefillCountdown(usesWallet ? credits.data?.nextRefillAt : credits.data?.resetsAt, credits.data?.serverNow, credits.dataUpdatedAt)
  const support = useNativeRewardSupport(true)
  const reward = useEarnPreviewCreditMutation(request.kind)
  const { dialogRef, closeRef, close } = useCreditDialogFocus(request)
  const available = (credits.data?.totalRemaining ?? 0) > 0
  const noNativeAdSupport = !support.isPending && !support.data
  const rewardsDisabled = credits.data?.rewardMode === 'disabled'
  const rewardLimitReached = credits.data?.adRewardsRemaining === 0 && !credits.data?.pendingRewardSessionId
  const canShowAdAction = !noNativeAdSupport && !rewardsDisabled && !rewardLimitReached
  const canEarn = canShowAdAction && support.data && Boolean(credits.data)
  useEffect(() => {
    if (!isInfo && available && !reward.isPending) resolve(request.id, true)
  }, [available, isInfo, request.id, resolve, reward.isPending])
  const handleReward = async () => {
    try { await reward.mutateAsync(); resolve(request.id, true) } catch { /* 실패 안내는 mutation.error로 표시하고 같은 보상을 다시 확인한다. */ }
  }
  const history = isInfo && credits.data?.capacity
    ? <AiCreditHistory balance={credits.data.totalRemaining} serverNow={credits.data.serverNow} />
    : null
  return createPortal(
    <div className="option-picker-backdrop fixed inset-0 z-[200] flex items-center justify-center bg-ink/45 px-4 py-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="preview-credit-title" className={`option-picker-enter flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-surface p-4 shadow-2xl ${isInfo ? 'h-[min(42rem,calc(100dvh-2rem))]' : ''}`}>
        <header className="flex shrink-0 items-center gap-2">
          <Sparkles size={19} className="text-accent" aria-hidden />
          <h2 id="preview-credit-title" className="flex-1 text-lg font-semibold">{isInfo ? `${creditLabel} 안내` : `${creditLabel}이 부족해요`}</h2>
          <button ref={closeRef} type="button" onClick={close} aria-label={`${creditLabel} 안내 닫기`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-canvas"><X size={20} /></button>
        </header>
        <div className={`min-h-0 overflow-y-auto overscroll-contain break-keep [overflow-wrap:anywhere] ${isInfo ? 'flex-1' : ''}`}>
          {isInfo && credits.data && <CreditBalance credits={credits.data} waitSeconds={waitSeconds}
            showRewards={Boolean(support.data) && !rewardsDisabled} />}
          {credits.isPending ? <p className="mt-3 text-sm text-muted" role="status">사용권 확인 중…</p> : !credits.data ? null : available ? (
            <p className="mt-2 text-sm leading-6 text-muted">
              코디 추천과 룩북 생성에 사용해요.
              {usesWallet && ' 한 시간에 1개씩 충전돼요.'}
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted">
              <span className="font-semibold tabular-nums" data-credit-refill-countdown>
                {waitSeconds === 0 ? '충전 시간을 확인하고 있어요.' : `다음 충전까지 ${formatCreditRefillTime(waitSeconds)} 남았어요.`}
              </span>
              {canShowAdAction && ' 광고를 보면 사용권 1개를 바로 받을 수 있어요.'}
            </p>
          )}
          {credits.data && noNativeAdSupport && !available && <p className="mt-3 text-xs leading-5 text-muted">광고 보상은 광고 기능이 포함된 iOS 앱에서 이용할 수 있어요.</p>}
          {rewardsDisabled && !available && <p className="mt-3 text-xs text-muted">광고 보상을 준비 중이에요. 충전 후 다시 이용해주세요.</p>}
          {rewardLimitReached && !available && <p className="mt-3 text-xs text-muted">오늘의 광고 보상을 모두 받았어요. 충전 후 다시 이용해주세요.</p>}
          {(reward.error || credits.error) && <p role="alert" className="mt-3 text-xs leading-5 text-danger">{(reward.error ?? credits.error)?.message}</p>}
          {history}
        </div>
        <footer className="shrink-0 pt-3">
          {(isInfo && available) || !canShowAdAction ? (
            <button type="button" onClick={close} className="min-h-12 w-full rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white">확인</button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={close} className="min-h-12 rounded-xl border border-line bg-canvas px-2 py-2 text-sm font-bold">기다리기</button>
              <button type="button" disabled={!canEarn || reward.isPending || credits.isPending} onClick={() => void handleReward()} className="flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-2 py-2 text-sm font-bold text-white disabled:opacity-50">
                {reward.isPending ? <><LoaderCircle size={16} className="shrink-0 motion-safe:animate-spin" />확인 중…</> : credits.data?.pendingRewardSessionId ? '보상 확인' : '광고 보기'}
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>, document.body,
  )
}
