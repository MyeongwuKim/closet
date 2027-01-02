import { useEffect, useState } from 'react'
import type { WardrobeItem, WeatherSnapshot } from '@closet/types'
import { useWardrobeItemsQuery } from '../../../../closet/api/wardrobeQueries'
import { readNotificationWeatherPreferences } from '../../../../settings/utils/notificationWeatherPreferences'
import { useLocationWeather } from '../../../../weather/hooks/useLocationWeather'
import { readLocationPermission } from '../../../../weather/utils/locationPermission'
import { WeatherSnapshotSummary } from '../../../../weather/components/WeatherSnapshotSummary'
import { usePlannerWeekQuery } from '../../../api/plannerQueries'
import { getCurrentWeekStart } from '../../../data/weeklyPlan'
import { getKoreaPlannerTomorrow } from '../../../utils/plannerWear'
import { applyForecastSeason, newConversationRequest, planConversation, type OutfitRequest, type OutfitSelection } from '../../../utils/conversationOutfit'
import { TodayOutfitRecommendationResult } from '../TodayOutfitRecommendationResult'
import { ConversationReply } from '../ConversationConfirmation'
import { ConversationThread, type ThreadProps } from '../ConversationThread'
import { ConversationComposer } from './ConversationComposer'

interface RequestProps {
  date: string
  viewerId: string
  text: string
  initialItemIds?: string[]
  onMessage: (text: string) => void
  weather: WeatherSnapshot | null
  hasScheduledOutfit: boolean
  onEdit: (text: string) => void
  onOpenCloset: () => void
  onOpenLookbook: () => void
  onApplied: () => void
}

type History = NonNullable<ThreadProps['history']>

// 무료 안내도 화면에는 남긴다. 복원과 모델 문맥에는 선택한 코디만 사용한다.
function selections(history: History) {
  return history.filter(entry => 'choices' in entry)
}

type Turn = {
  id: number
  message: string
  request?: OutfitRequest
  selection?: OutfitSelection
  note?: string
  suggestions?: WardrobeItem[]
  weatherDate?: string
  history: History
  editing?: boolean
  awaitingForecast?: { preferredId?: string; draft?: OutfitRequest; directItemIds?: string[]; editReset: boolean; mode?: 'change' }
}

/** 오늘 채팅 추천은 이미 허용된 위치만 사용한다. 확인 전에 예보 또는 계절 기준을 확정해 재추천을 막는다. */
function useTodayChatWeather(date: string, enabled: boolean) {
  const { weather, actions: { loadWeather } } = useLocationWeather(date, { keepRequestedSnapshot: true })
  const [checkedDate, setCheckedDate] = useState<string>()
  const pending = enabled && checkedDate !== date
  useEffect(() => {
    if (!pending) return
    let active = true
    async function checkWeather() {
      if (readNotificationWeatherPreferences().locationWeatherDisabled) return
      if (await readLocationPermission() === 'granted' && active) await loadWeather()
    }
    const finish = () => { if (active) setCheckedDate(date) }
    void checkWeather().then(finish, finish)
    return () => { active = false }
  }, [date, pending, loadWeather])
  return { weather, pending }
}

/** 날씨 질문은 무료 예보만 사용한다. 내일 예보를 기존 코디의 날짜나 저장 기온으로 덮어쓰지 않는다. */
function WeatherReply({ date, selection, forecast }: { date: string; selection?: OutfitSelection; forecast: ReturnType<typeof useLocationWeather> }) {
  if (forecast.errorMessage) return <button className="min-h-11 text-sm" onClick={forecast.actions.retry}>{forecast.errorMessage} · 다시 시도</button>
  const weather = forecast.weather
  if (weather?.date !== date) return <p role="status">예보를 확인하고 있어요.</p>
  const items = selection?.choices[selection.index].items
  const hasOuter = items?.some(item => item.category === 'outer')
  const outsideSeason = items?.some(item => !item.seasons.includes(weather.recommendedSeason))
  return <div className="space-y-3 rounded-2xl bg-canvas p-4 text-sm">
    <b>{date} 예보</b><WeatherSnapshotSummary weather={weather} />
    {items && <p>{weather.recommendedSeason === 'winter' && !hasOuter ? '지금 코디에는 겉옷이 없어요. 겨울용 겉옷을 챙기는 게 좋아요.'
      : outsideSeason ? '예보에 맞는 계절로 등록되지 않은 옷이 있어요. 기온에 맞춰 겹쳐 입을 옷을 확인해 보세요.'
        : '지금 코디의 옷은 모두 예보에 맞는 계절로 등록돼 있어요.'}</p>}
  </div>
}

export function RecommendationRequestStep(props: RequestProps) {
  const wardrobe = useWardrobeItemsQuery(true)
  if (wardrobe.isError) return <button className="min-h-11" onClick={() => void wardrobe.refetch()}>옷장 다시 불러오기</button>
  if (!wardrobe.data) return <ConversationReply message={props.text} status="옷장을 확인하고 있어요" />
  return <Conversation {...props} items={wardrobe.data} />
}

/** 화면을 닫으면 원문과 대화 내 선택은 폐기한다. 유료 요청은 조건을 바꿀 때만 새로 만들고 복원에는 받은 응답을 그대로 쓴다. */
function Conversation({ text, initialItemIds, onMessage, date, viewerId, weather, hasScheduledOutfit, onEdit, onOpenCloset, onOpenLookbook, onApplied, items }: RequestProps & { items: WardrobeItem[] }) {
  function next(message: string, id: number, history: History, preferredId?: string, draft?: OutfitRequest, directItemIds?: string[], editReset = false, snapshot = weather, mode?: 'change'): Turn {
    const last = editReset ? undefined : selections(history).at(-1)
    const plan = planConversation(message, items, date, snapshot, last, preferredId, draft, id === 0 ? initialItemIds : directItemIds, mode)
    const base = { id, message, history }
    switch (plan.kind) {
      case 'request': return {
        ...base, request: editReset ? { ...plan.request, startsContext: 'reset' } : plan.request,
        awaitingForecast: !plan.request.explicitSeason && plan.request.date === date && snapshot?.date !== date
          ? { preferredId, draft, directItemIds, editReset, mode } : undefined,
      }
      case 'choice': {
        if (!last) return { ...base, note: '먼저 추천을 받아주세요.' }
        const request = { ...last.request, startsContext: undefined, leadIn: undefined, pinned: plan.pinned ?? last.request.pinned }
        return { ...base, request, selection: { ...last, request, index: plan.index }, note: plan.note }
      }
      case 'previous': {
        const previous = selections(history).at(-2)
        return previous ? { ...base, request: { ...previous.request, startsContext: undefined, leadIn: undefined }, selection: previous, note: '이전 코디를 다시 열었어요.' }
          : { ...base, note: '아직 이전 코디가 없어요.' }
      }
      case 'weather': return { ...base, weatherDate: plan.tomorrow ? getKoreaPlannerTomorrow(date) : date }
      case 'notice': return { ...base, note: plan.note, suggestions: plan.suggestions }
    }
  }
  const [turn, setTurn] = useState(() => next(text, 0, []))
  const previous = selections(turn.history).at(-1)
  const send = (message: string, selection?: OutfitSelection, preferredId?: string) => {
    onMessage(message)
    const reply = turn.note ?? (turn.weatherDate && conditions
      ? [turn.weatherDate, conditions.summary, '체감 ' + conditions.apparentTemperatureC + '°C'].join(' · ') : undefined)
    if (selection && !turn.selection && selection.choices[0]?.conversationScope === 'new') {
      selection = { ...selection, request: newConversationRequest(selection.request, items) }
    }
    const entry = selection
      ? { ...selection, request: { ...selection.request, message: turn.message } }
      : !turn.request && reply ? { message: turn.message, reply } : undefined
    const history = entry ? [...turn.history, entry].slice(-12) : turn.history
    const selected = !turn.selection && turn.request?.candidates.length === 1 ? turn.request.filters.requiredItemIds[0] : undefined
    const draft = !selection && !turn.selection && !turn.editing ? turn.request : undefined
    setTurn(next(message, turn.id + 1, history, preferredId ?? selected, draft,
      turn.editing ? turn.request?.directItemIds : undefined, turn.editing && turn.request?.startsContext === 'reset', conditions,
      selection || (previous && !turn.request?.startsContext) ? 'change' : undefined))
  }
  const back = () => {
    if (!previous) return onEdit(turn.request?.directItemIds && turn.message === '이 옷으로 코디해 줘' ? '' : turn.message)
    onMessage(previous.request.message)
    setTurn({ id: turn.id + 1, message: previous.request.message, history: turn.history.slice(0, turn.history.lastIndexOf(previous)), request: previous.request, selection: previous })
  }
  const tomorrow = turn.request?.date === getKoreaPlannerTomorrow(date)
  const targetDate = turn.weatherDate ?? turn.request?.date ?? date
  const week = usePlannerWeekQuery(getCurrentWeekStart(new Date(targetDate + 'T00:00:00')), tomorrow)
  const forecast = useLocationWeather(targetDate, { autoLoad: Boolean(turn.weatherDate) || (tomorrow && !turn.selection && !turn.editing), keepRequestedSnapshot: true })
  const today = useTodayChatWeather(date, Boolean(turn.request && !tomorrow && !turn.selection && !turn.editing && !weather && !forecast.weather))
  const snapshot = turn.weatherDate || tomorrow ? forecast.weather : weather ?? forecast.weather ?? today.weather
  const conditions = snapshot?.date === targetDate ? snapshot : null
  // 달력 계절에 한 벌만 남아 자동 고정된 옷은 예보 확인 후 전체 옷장에서 다시 찾는다.
  if (turn.awaitingForecast && conditions && turn.request?.season !== conditions.recommendedSeason && !turn.selection && !turn.editing) {
    const { preferredId, draft, directItemIds, editReset, mode } = turn.awaitingForecast
    setTurn(next(turn.message, turn.id, turn.history, preferredId, draft, directItemIds, editReset, conditions, mode))
    return null
  }
  const request = turn.request && conditions && !turn.selection
    ? applyForecastSeason(turn.request, conditions.recommendedSeason, items)
    : turn.request
  if (turn.editing) return (
    <section className="flex h-full flex-col gap-3">
      <div className="flex-1 overflow-y-auto">
        {previous && <p className="rounded-xl bg-canvas p-3 text-sm">{previous.choices[previous.index].items.map(item => item.name).join(' · ')}</p>}
        <p className="mt-3 text-sm">수정한 요청을 보내면 조건을 다시 확인해요.</p>
        <button type="button" className="min-h-11 text-sm font-bold text-accent" onClick={back}>취소</button>
      </div>
      <ConversationComposer initialText={turn.message} onSend={send} />
    </section>
  )
  if (!request) return (
    <section className="flex h-full flex-col gap-3">
      <ConversationThread message={turn.message} history={turn.history} turnId={turn.id}>
        {turn.weatherDate && <WeatherReply forecast={forecast} key={turn.weatherDate} date={turn.weatherDate} selection={previous} />}
        {turn.note && <p className="mt-3 whitespace-pre-line rounded-2xl rounded-tl bg-canvas p-4 text-sm leading-relaxed" role="status">{turn.note}</p>}
        {turn.suggestions?.map(item => <button type="button" key={item.id} className="mr-2 min-h-11 rounded-xl border border-line px-3 text-sm"
          onClick={() => send(item.name + ' 중심으로 추천해 줘', undefined, item.id)}>{item.name}</button>)}
        <button type="button" className="block min-h-11 text-sm font-bold text-accent" onClick={back}>{previous ? '이전 코디 보기' : '메시지 수정'}</button>
      </ConversationThread>
      <ConversationComposer onSend={send} />
    </section>
  )
  if (tomorrow && week.isError) return <button className="min-h-11" onClick={() => void week.refetch()}>내일 일정 다시 불러오기</button>
  if (today.pending) {
    return <ConversationReply leadIn={request.leadIn} history={turn.history} turnId={turn.id} message={turn.message} status="오늘 예보를 확인하고 있어요" />
  }
  if (tomorrow && (!week.data || (!turn.selection && !conditions && !forecast.errorMessage))) {
    return <ConversationReply leadIn={request.leadIn} history={turn.history} turnId={turn.id} message={turn.message} status="내일 일정과 예보를 확인하고 있어요" />
  }
  const choose = (id: string) => {
    const group = request.candidates.find(list => list.some(item => item.id === id))
    if (!group) return
    if (request.candidates.length === 1 && group.length > 1 && request.filters.requiredItemIds.includes(id)
      && !request.pinned.includes(id) && !request.filters.excludedItemIds.length) {
      setTurn({ ...turn, id: turn.id + 1, request: { ...request,
        anchors: request.anchors.filter(anchor => anchor !== id),
        filters: { ...request.filters, requiredItemIds: request.filters.requiredItemIds.filter(item => item !== id),
          candidateItemIds: group.slice(0, 200).map(item => item.id) },
      } })
      return
    }
    const substitute = (old: string) => group.some(item => item.id === old) ? id : old
    // 한 가지 옷 조건은 자동 비교와 직접 선택 사이를 오갈 수 있다.
    if (request.filters.candidateItemIds) {
      const requiredItemIds = [...new Set([id, ...request.filters.requiredItemIds])]
      if (requiredItemIds.length > 5) return
      setTurn({ ...turn, id: turn.id + 1, request: { ...request, anchors: [id, ...request.anchors],
        filters: { ...request.filters, candidateItemIds: undefined, requiredItemIds } } })
      return
    }
    const requiredItemIds = request.filters.requiredItemIds.map(substitute)
    if (new Set(requiredItemIds).size !== requiredItemIds.length || request.pinned.some(pin => !requiredItemIds.includes(pin))) return
    setTurn({ ...turn, id: turn.id + 1, request: { ...request, anchors: request.anchors.map(substitute), filters: { ...request.filters, requiredItemIds } } })
  }
  const previousAvailable = previous?.choices[previous.index].items.every(old =>
    items.some(item => item.id === old.id && !item.archivedAt && item.classificationStatus === 'classified' && item.category && item.category !== 'other'))
  return <TodayOutfitRecommendationResult key={turn.id} viewerId={viewerId} date={targetDate} mode={tomorrow ? 'tomorrow' : 'today'}
    hasScheduledOutfit={tomorrow ? Boolean(week.data?.find(entry => entry.date === targetDate)?.itemIds.length) : hasScheduledOutfit} baseItemId={request.filters.requiredItemIds[0]}
    includeAlternatives season={request.season} colorScheme={request.scheme}
    weather={turn.selection ? turn.selection.choices[turn.selection.index].weather
      : conditions?.date === targetDate && conditions.recommendedSeason === request.season ? conditions : null}
    onCancelCredit={back} onApplied={onApplied} onOpenLookbook={onOpenLookbook} onOpenCloset={onOpenCloset}
    conversation={{ history: turn.history, leadIn: request.leadIn, turnId: turn.id, tomorrow, forecast: conditions?.recommendedSeason === request.season ? conditions : null, message: turn.message, request, selection: turn.selection,
      previous: previousAvailable ? previous : undefined, note: turn.note, onSend: send, onPick: choose,
      onEdit: () => setTurn({ ...turn, editing: true }),
      onUnpin: selection => {
        const reset = { ...request, pinned: [], filters: { ...request.filters, requiredItemIds: request.filters.requiredItemIds.filter(id => !request.pinned.includes(id)) } }
        setTurn({ ...turn, id: turn.id + 1, request: reset, selection: { ...selection, request: reset }, note: '고정을 풀었어요.' })
      },
    }} />
}
