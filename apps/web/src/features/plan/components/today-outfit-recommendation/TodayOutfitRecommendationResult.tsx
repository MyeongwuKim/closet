import { getStylingPoint, getRecommendationCriteria, recommendationPreview } from './selectionCriteria'
import { conversationMessages } from '../../utils/conversationOutfit'
import { useConversationApproval } from '../../hooks/useConversationApproval'
import { ConversationConfirmation, ConversationReply, type ConversationTurn } from './ConversationConfirmation'
import { ConversationResult } from './ConversationResult'
import { AiCreditActionButton } from '../../../lookbook/components/AiCreditActionButton'
import { PreviewCreditSummary } from '../../../lookbook/components/PreviewCreditSummary'
import { useState } from 'react'
import { usePreviewCreditDialogStore } from '../../../lookbook/stores/usePreviewCreditDialogStore'
import { Link } from 'react-router-dom'
import type { Season, WardrobeItem, WeatherSnapshot } from '@closet/types'
import {
  Bookmark,
  CalendarPlus,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { seasonLabels } from '../../../../constants/seasons'
import { useWardrobeItemsQuery } from '../../../closet/api/wardrobeQueries'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { useClosetStore } from '../../../closet/stores/useClosetStore'
import { useTodayOutfitRecommendationResult } from '../../hooks/useTodayOutfitRecommendationResult'
import { getOutfitSlotId } from '../../../lookbook/utils/outfitSelection'
import type { OutfitSlot } from '../../../lookbook/components/outfitSlots'
import { getColorSchemeLabel, type ColorScheme } from '../../data/colorSchemes'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'
import { TodayOutfitRecommendationDialog } from '../TodayOutfitRecommendationDialog'
import { TodayOutfitRecommendationLoading } from '../TodayOutfitRecommendationLoading'
import { RecommendationExplanationDialog } from './RecommendationExplanationDialog'
import { RecommendationHistoryDialog } from './RecommendationHistoryDialog'
import { useRecommendationPlannerOffer } from '../../hooks/useRecommendationPlannerOffer'
import { RecommendationLookbookSave } from './RecommendationLookbookSave'
import { WeatherSnapshotSummary } from '../../../weather/components/WeatherSnapshotSummary'
import { recommendationDayLabel, type RecommendationMode } from './recommendationFlow'

interface TodayOutfitRecommendationResultProps {
  conversation?: ConversationTurn
  onCancelCredit: () => void
  viewerId: string
  date: string
  season: Season
  colorScheme: ColorScheme
  includeAlternatives?: boolean
  baseItemId?: string
  weather?: WeatherSnapshot | null
  hasScheduledOutfit: boolean
  mode: RecommendationMode
  onOpenCloset: () => void
  onOpenLookbook?: () => void
  onApplied?: () => void
}

function RecommendationRefreshLoading({
  items,
  season,
  colorScheme,
}: {
  items: WardrobeItem[]
  season: Season
  colorScheme: ColorScheme
}) {
  return (
    <div
      className="ai-recommendation-chat-enter flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto text-center"
      role="status"
      aria-live="polite"
      aria-label="다른 추천 코디를 고르고 있어요"
    >
      <div
        className="relative grid min-h-20 w-full max-h-52 flex-1 grid-cols-2 gap-1 overflow-hidden rounded-xl bg-canvas p-1.5"
        aria-hidden="true"
      >
        {items.slice(0, 4).map((item, index) => (
          <span
            className="ai-recommendation-refresh-item flex min-h-0 items-center justify-center overflow-hidden rounded-lg bg-surface"
            style={{ animationDelay: `${index * 140}ms` }}
            key={item.id}
          >
            <ClosetItemVisual item={item} compact />
          </span>
        ))}
        <span className="absolute inset-0 bg-canvas/35" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-xl bg-ink text-white shadow-lg">
            <Sparkles className="ai-outfit-loading-sparkles" size={17} />
          </span>
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-secondary-soft px-2 py-1 text-[10px] font-black text-brand-secondary-ink">
          <Sparkles size={11} /> {seasonLabels[season]} · {colorScheme === 'auto' ? '옷장 추천' : getColorSchemeLabel(colorScheme)}
        </span>
        <h2 className="mt-2 text-sm leading-5 font-semibold tracking-[-0.02em]">
          다른 조합을 맞춰보고 있어요
        </h2>
        <p className="mt-1 text-[11px] leading-4 text-muted">
          선택한 조건에 맞는 조합을 찾고 있어요.
          <span className="ml-1 inline-flex gap-0.5" aria-hidden="true">
            <span className="ai-outfit-loading-dot">.</span>
            <span className="ai-outfit-loading-dot">.</span>
            <span className="ai-outfit-loading-dot">.</span>
          </span>
        </p>
      </div>
    </div>
  )
}

/** 계절·색감·기준 옷에 맞춘 조합과 설명을 표시한다. 재추천·일정 적용·코디북 저장을 제공하고 일반 추천의 스타일링 포인트는 사진 아래에 바로 표시한다. */
export function TodayOutfitRecommendationResult({
  onCancelCredit,
  conversation,
  viewerId,
  date,
  season,
  colorScheme,
  includeAlternatives,
  baseItemId,
  weather,
  hasScheduledOutfit,
  mode,
  onOpenCloset,
  onOpenLookbook,
  onApplied,
}: TodayOutfitRecommendationResultProps) {
  const { approval, confirm, accepted } = useConversationApproval()
  const replay = conversation?.selection?.choices
  const dayLabel = recommendationDayLabel(mode, date)
  const closetItems = useClosetStore((state) => state.items)
  const [activeOverlay, setActiveOverlay] = useState<
    'explanation' | 'detail-result' | 'detail-explanation' | 'previous-history' | 'current-history' | { slotId: OutfitSlot['id'] } | null
  >(null)
  const initialSlotId = typeof activeOverlay === 'object' ? activeOverlay?.slotId : undefined
  const isDetailOpen =
    Boolean(initialSlotId) ||
    activeOverlay === 'detail-result' ||
    activeOverlay === 'detail-explanation'
  const wardrobeQuery = useWardrobeItemsQuery(isDetailOpen)
  const {
    recommendation,
    choices,
    replacementContext,
    previousDate,
    hasPreviousDayPlan,
    recommendationQuery,
    refreshSourceItems,
    hasOtherCombination,
    errorMessage,
    isSaving: isApplyingRecommendation,
    actions,
  } = useTodayOutfitRecommendationResult({
    filters: conversation?.request.filters,
    chat: conversation && !replay ? {
      conversation: conversationMessages((conversation.history ?? []).filter(entry => 'choices' in entry), conversation.request),
      continueConversation: !conversation.request.startsContext && conversation.previous ? true : undefined,
      previousItemIds: conversation.request.startsContext ? undefined : conversation.previous?.choices[conversation.previous.index].items.map(item => item.id),
    } : undefined,
    confirmInline: conversation ? confirm : undefined,
    replay,
    initialChoice: conversation?.selection?.index,
    onCancelCredit,
    viewerId,
    date,
    season,
    colorScheme,
    includeAlternatives,
    baseItemId,
    weather,
    hasScheduledOutfit,
    mode,
  })
  const lookbookOffer = useRecommendationPlannerOffer(actions.applyRecommendation, () => onApplied?.(), recommendationQuery.isFetching)
  const applyingToPlanner = isApplyingRecommendation || lookbookOffer.isApplying
  const isSaving = applyingToPlanner || Boolean(lookbookOffer.draft)

  const awaitingCredit = usePreviewCreditDialogStore(state => state.request?.kind === 'recommendation' && state.request.purpose !== 'info')
  if (approval && conversation) {
    return <ConversationConfirmation turn={conversation} approval={approval} items={recommendationQuery.wardrobeItems} />
  }
  if (conversation && recommendationQuery.isLoading) {
    return <ConversationReply leadIn={conversation.leadIn} history={conversation.history} turnId={conversation.turnId} message={conversation.message} status={accepted ? '코디를 고르고 있어요' : '옷장을 확인하고 있어요'} />
  }
  if (recommendationQuery.isLoading && awaitingCredit) return null
  if (recommendationQuery.isLoading) {
    return <TodayOutfitRecommendationLoading dayLabel={dayLabel} fetching={recommendationQuery.fetchStatus === 'fetching'} />
  }

  if (recommendationQuery.isError || !recommendation) {
    const failure = (
      <section className={conversation ? "rounded-2xl bg-canvas p-4" : "flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface p-5 text-center"}>
        <p className="text-sm font-black">
          {baseItemId
            ? '이 옷에 맞는 코디를 불러오지 못했어요'
            : `${dayLabel}의 코디를 불러오지 못했어요`}
        </p>
        <PreviewCreditSummary kind="recommendation" />
        <p className="mt-2 text-xs leading-5 text-muted" role="alert">
          {errorMessage}
        </p>
        {replay && conversation ? (
          <button className="mt-3 min-h-11 font-semibold text-accent" onClick={conversation.onEdit}>메시지 수정</button>
        ) : <AiCreditActionButton confirmInQuery
          kind="recommendation"
          label="다시 시도"
          adLabel="광고 보고 추천받기"
          onClick={() => void recommendationQuery.refetch()}
          disabled={recommendationQuery.isFetching}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-bold disabled:opacity-50"
        >
          <RefreshCw
            className={recommendationQuery.isFetching ? 'animate-spin' : ''}
            size={14}
          />
        </AiCreditActionButton>}
      </section>
    )
    return conversation ? <ConversationReply leadIn={conversation.leadIn} history={conversation.history} turnId={conversation.turnId} message={conversation.message} onSend={conversation.onSend}>{failure}</ConversationReply> : failure
  }

  if (!recommendation.ready) {
    const actionClass = 'mt-4 flex w-full items-center justify-center gap-1 rounded-xl bg-ink px-4 py-3 text-sm font-bold text-white'
    const unavailable = (
      <section className={conversation ? "rounded-2xl border border-line p-4" : "flex h-full flex-col justify-center rounded-2xl border border-line bg-surface p-4"}>
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sage">
            <Sparkles size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black tracking-[0.08em] text-accent">
              {dayLabel}의 추천
            </p>
            <h2 className="mt-1 text-base font-semibold">
              {formatRecommendationHeadline(recommendation.headline)}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              {recommendation.summary}
            </p>
          </div>
        </div>
        {conversation && <button className={actionClass} onClick={onCancelCredit}>{conversation.previous ? '이전 코디 보기' : '메시지 수정'}</button>}
        {recommendation.seenOutfitsOnly ? (
          <button type="button" onClick={() => setActiveOverlay('current-history')} className={actionClass}>이전 추천 보기 <ChevronRight size={16} /></button>
        ) : recommendation.previousDayRepeatOnly ? (
          hasPreviousDayPlan ? (
            <Link to={`/plan/${previousDate}`} onClick={onOpenLookbook} className={actionClass}>전날 코디 보기 <ChevronRight size={16} /></Link>
          ) : (
            <button type="button" onClick={() => setActiveOverlay('previous-history')} className={actionClass}>전날 코디 보기 <ChevronRight size={16} /></button>
          )
        ) : (
          <button type="button" onClick={onOpenCloset} className={actionClass}>옷 등록하러 가기 <ChevronRight size={16} /></button>
        )}
        {(activeOverlay === 'previous-history' || activeOverlay === 'current-history') && (
          <RecommendationHistoryDialog date={activeOverlay === 'previous-history' ? previousDate : date} scope="all" onClose={() => setActiveOverlay(null)} />
        )}
      </section>
    )
    return conversation ? <ConversationReply leadIn={conversation.leadIn} history={conversation.history} turnId={conversation.turnId} message={conversation.message} onSend={conversation.onSend}>{unavailable}</ConversationReply> : unavailable
  }

  const criteria = getRecommendationCriteria(recommendation)
  const styling = getStylingPoint(recommendation)
  const preview = recommendationPreview(recommendation, criteria)
  const look = { items: recommendation.items, name: formatRecommendationHeadline(recommendation.headline), season, style: recommendation.style }
  const isColorSchemeFallback =
    colorScheme !== 'auto' && recommendation.colorSchemeApplied === false
  const recommendationLabel = isColorSchemeFallback
    ? '기본 추천'
    : colorScheme === 'auto'
      ? '옷장 추천'
      : getColorSchemeLabel(colorScheme)

  return (
    <>
      <section
        key={conversation ? 'conversation' : `${recommendation.headline}:${recommendation.items.map((item) => item.id).join(',')}`}
        className={`flex h-full min-h-0 flex-col overflow-hidden bg-surface ${conversation ? 'pb-[env(safe-area-inset-bottom)]' : ''}`}
        aria-busy={recommendationQuery.isFetching || lookbookOffer.isApplying}
        inert={Boolean(lookbookOffer.draft)}
      >
        {conversation ? (
          <ConversationResult turn={conversation} choices={choices} selection={recommendation} disabled={isSaving}
            wardrobe={recommendationQuery.wardrobeItems} context={replacementContext}
            onChange={actions.editChoice} onChoice={actions.selectChoice}
            onDetails={() => setActiveOverlay('explanation')} onEdit={() => setActiveOverlay('detail-result')} />
        ) : <>
        {recommendationQuery.isFetching && !awaitingCredit ? (
          <RecommendationRefreshLoading
            items={
              refreshSourceItems.length > 0
                ? refreshSourceItems
                : recommendation.items
            }
            season={season}
            colorScheme={colorScheme}
          />
        ) : (
          <div className="color-lab-recommendation-result min-h-0 flex-1 overflow-y-auto pb-3">
            {choices.length > 1 && (
              <div role="group" aria-label="추천 코디 선택" className="mb-3 flex gap-1.5">
                {choices.map((choice, index) => (
                  <button key={choice.items.map(item => item.id).join(',')} type="button"
                    disabled={isSaving} aria-pressed={choice === recommendation} onClick={() => actions.selectChoice(index)}
                    className="min-h-11 flex-1 rounded-xl bg-canvas text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white">
                    코디 {index + 1}
                  </button>
                ))}
              </div>
            )}
            <div
              className="color-lab-recommendation-photo styling-flatlay grid w-full grid-cols-2 gap-1.5 rounded-2xl p-2"
              data-count={recommendation.items.length}
              role="group" aria-label="옷별 교체"
            >
              {recommendation.items.map((item) => (
                <button
                  type="button" aria-label={`${item.name} 바꾸기`}
                  aria-haspopup="dialog" disabled={isSaving}
                  onClick={() => {
                    const slotId = getOutfitSlotId(item)
                    setActiveOverlay(slotId ? { slotId } : 'detail-result')
                  }}
                  className="recommendation-photo-item flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-lg hover:ring-1 hover:ring-accent/40 focus-visible:outline-accent"
                  key={item.id}
                >
                  <ClosetItemVisual item={item} />
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-line text-xs text-muted">
              <span>사진을 눌러 옷 바꾸기</span>
              <button type="button" aria-label="추천 코디 구성 변경하기" aria-haspopup="dialog"
                disabled={isSaving} onClick={() => setActiveOverlay('detail-result')}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-accent">
                코디 편집 <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                {styling && <h2 className="text-base font-bold tracking-tight">스타일링 포인트</h2>}
                <span
                  className="inline-flex min-w-0 items-center gap-1 rounded-full bg-sage px-2.5 py-1 text-xs font-semibold text-accent"
                >
                  <Sparkles className="shrink-0" size={11} />
                  <span className="truncate">
                    {seasonLabels[season]} · {recommendationLabel}
                  </span>
                </span>
              </div>
              {!styling && (
                <h2 className="mt-2 break-keep text-xl leading-7 font-bold tracking-[-0.03em] [overflow-wrap:anywhere]">
                  {formatRecommendationHeadline(recommendation.headline)}
                </h2>
              )}
              {preview && (
                <p className={styling
                  ? 'mt-2 break-keep text-sm leading-6 tracking-[-0.01em] text-ink/85 wrap-anywhere'
                  : 'mt-1 break-keep text-sm leading-5 text-muted wrap-anywhere'}>
                  {preview}
                </p>
              )}
              {isColorSchemeFallback && (
                <div
                  className="mt-2 rounded-xl border border-accent/20 bg-accent/5 px-3 py-2 text-[11px] leading-4 text-ink"
                  role="status"
                >
                  <strong className="block font-black">
                    {getColorSchemeLabel(colorScheme)} 조합을 찾지 못했어요
                  </strong>
                  <span className="mt-0.5 block text-muted">
                    대신 다른 색으로 맞췄어요.
                  </span>
                </div>
              )}
              {recommendation.weather && (
                <WeatherSnapshotSummary weather={recommendation.weather} compact />
              )}
              {styling === undefined && (!criteria || criteria.length > 0) && (
                <button
                  type="button"
                  onClick={() => setActiveOverlay('explanation')}
                  className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-canvas px-3 text-sm font-semibold text-ink"
                  aria-haspopup="dialog"
                  aria-expanded={activeOverlay === 'explanation'}
                  aria-label="설명 전체 보기"
                >
                  <span>{criteria ? '코디 선정 기준' : '코디 포인트'}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-accent">설명 전체 보기 <ChevronRight size={14} /></span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-1 border-t border-line/70">
          <PreviewCreditSummary kind="recommendation" />
          {hasOtherCombination ? (
            <AiCreditActionButton confirmInQuery
              kind="recommendation"
              hasCreditSummary
              label="다른 추천"
              adLabel="광고 보고 다른 추천"
              onClick={actions.requestAnotherRecommendation}
              disabled={recommendationQuery.isFetching || isSaving}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-xs font-bold text-brand-secondary-ink disabled:opacity-50"
            >
              <RefreshCw
                className={recommendationQuery.isFetching ? 'animate-spin' : ''}
                size={15}
              />
            </AiCreditActionButton>
          ) : (
            <p className="pb-1 text-xs text-muted">
              {choices.length > 1 ? `추천 코디 ${choices.length}개` : '다른 조합이 없어요.'}
            </p>
          )}
        </div>
        </>}
        <div className="grid shrink-0 grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={(event) => lookbookOffer.openLookbook(look, event.currentTarget)}
            disabled={recommendationQuery.isFetching || isSaving}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-1 text-sm font-bold disabled:opacity-50"
          >
            <Bookmark size={16} /> 코디북에 저장
          </button>
          <button
            type="button"
            onClick={() => void lookbookOffer.apply(look)}
            disabled={recommendationQuery.isFetching || isSaving}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-accent px-1 py-3 text-sm font-bold text-surface disabled:opacity-50"
          >
            {applyingToPlanner ? (
              <LoaderCircle className="animate-spin" size={16} />
            ) : (
              <CalendarPlus size={16} />
            )}
            {hasScheduledOutfit ? `${dayLabel} 코디 바꾸기` : `${dayLabel} 일정에 담기`}
          </button>
        </div>
      </section>

      {lookbookOffer.draft && <RecommendationLookbookSave draft={lookbookOffer.draft} onFinish={lookbookOffer.finish} />}

      {isDetailOpen && (
        <TodayOutfitRecommendationDialog
          viewerId={viewerId}
          date={date}
          title={formatRecommendationHeadline(recommendation.headline)}
          backLabel={
            activeOverlay === 'detail-explanation'
              ? '추천 설명으로 돌아가기'
              : '추천 코디로 돌아가기'
          }
          items={wardrobeQuery.data ?? closetItems}
          initialItems={recommendation.items}
          initialSlotId={initialSlotId}
          style={null}
          season={season}
          hasScheduledOutfit={hasScheduledOutfit}
          mode={mode}
          isSaving={isSaving}
          onClose={() =>
            setActiveOverlay(
              activeOverlay === 'detail-explanation' ? 'explanation' : null,
            )
          }
          onApplied={onApplied ?? (() => setActiveOverlay(null))}
          onApply={actions.applyRecommendation}
        />
      )}

      {activeOverlay === 'explanation' && (
        <RecommendationExplanationDialog
          headline={recommendation.headline}
          summary={recommendation.summary}
          reasons={recommendation.reasons}
          selectionCriteria={recommendation.selectionCriteria}
          season={season}
          style={null}
          colorScheme={colorScheme}
          colorSchemeApplied={recommendation.colorSchemeApplied}
          items={recommendation.items}
          dayLabel={dayLabel}
          onClose={() => setActiveOverlay(null)}
          onOpenDetails={() => setActiveOverlay('detail-explanation')}
        />
      )}
    </>
  )
}
