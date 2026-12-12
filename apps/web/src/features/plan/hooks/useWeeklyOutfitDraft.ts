import { useEffect, useRef, useState } from 'react'
import { GraphqlRequestError } from '../../../lib/graphql'
import { getAccessToken } from '../../../lib/auth'
import { useUiStore } from '../../../stores/useUiStore'
import type { SavedOutfit } from '../../lookbook/types'
import { useClearPlannerEntryMutation, useSetPlannerEntryMutation } from '../api/plannerQueries'
import type { PlanEntry } from '../data/weeklyPlan'
import { usePlanStore } from '../stores/usePlanStore'
import { hasPlanEntryOutfit } from '../utils/plannerItems'

/** null은 저장된 배정을 비우고, 키가 없으면 실제 저장값을 그대로 사용한다. */
type WeeklyDraft = Record<string, SavedOutfit | null>
type DraftStep = { date: string; previous: SavedOutfit | null | undefined }

/** 저장 전 미리보기에는 실제 날짜의 정보와 초안의 코디만 합친다. 착용 완료에는 초안을 적용하지 않는다. */
function displayEntry(entry: PlanEntry, outfit: SavedOutfit | null | undefined): PlanEntry {
  if (outfit === undefined || entry.wornAt) return entry
  return {
    ...entry,
    outfitId: outfit?.id,
    title: outfit?.name ?? '',
    outfitStyle: outfit?.style,
    itemIds: outfit?.layers.map(layer => layer.wardrobeItemId) ?? [],
    outfitLayers: outfit?.layers,
    outfitItems: outfit?.outfitItems,
    previewImageUrl: outfit?.previewImageUrl,
  }
}

/** 요일별 초안, 순서대로 채우기, 되돌리기를 관리한다. '변경사항 저장'에서만 기존 날짜 배정 API를 호출한다. */
export function useWeeklyOutfitDraft(entries: PlanEntry[]) {
  const [pickedDate, setPickedDate] = useState<string | null>()
  const [drafts, setDrafts] = useState<WeeklyDraft>({})
  const [history, setHistory] = useState<DraftStep[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const sessionToken = useRef(getAccessToken())
  const saving = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const setEntry = useSetPlannerEntryMutation()
  const clearEntry = useClearPlannerEntryMutation()
  const pushToast = useUiStore(state => state.pushToast)
  const displayedEntries = entries.map(entry => displayEntry(entry, drafts[entry.date]))
  const activeDate = pickedDate === undefined
    ? (entries.find(entry => !entry.wornAt && !hasPlanEntryOutfit(entry)) ?? entries.find(entry => !entry.wornAt) ?? entries[0])?.date ?? null
    : pickedDate
  const activeEntry = displayedEntries.find(entry => entry.date === activeDate)
  const pendingDates = Object.keys(drafts)

  /** 직접 날짜를 누른 경우에만 이미 배정된 날짜로 이동한다. */
  const selectDate = (date: string) => {
    if (!saving.current) setPickedDate(date)
  }

  /** 현재 날짜에 초안을 기록하고, 코디를 담았으면 뒤쪽의 첫 번째 미정일을 선택한다. */
  const stage = (outfit: SavedOutfit | null) => {
    if (saving.current || !activeEntry || activeEntry.wornAt) return
    const date = activeEntry.date
    const current = entries.find(entry => entry.date === date)!
    if (outfit ? activeEntry.outfitId === outfit.id : !hasPlanEntryOutfit(activeEntry)) return
    const next = { ...drafts }
    if (outfit === null && !hasPlanEntryOutfit(current)) delete next[date]
    else if (outfit && outfit.id === current.outfitId) delete next[date]
    else next[date] = outfit
    setHistory(previous => [...previous, { date, previous: drafts[date] }])
    setDrafts(next)
    if (outfit) {
      const nextDate = displayedEntries.find(entry => entry.date > date && !entry.wornAt && !hasPlanEntryOutfit(entry))?.date
      setPickedDate(nextDate ?? null)
    }
  }

  /** 방금 바꾼 날짜의 초안을 복원하고 그 날짜를 다시 선택한다. */
  const undo = () => {
    const step = history.at(-1)
    if (!step || saving.current) return
    setDrafts(current => {
      const next = { ...current }
      if (step.previous === undefined) delete next[step.date]
      else next[step.date] = step.previous
      return next
    })
    setHistory(current => current.slice(0, -1))
    setPickedDate(step.date)
  }

  /** 서버가 주 전체를 응답하므로 날짜 순서로 요청한다. 성공한 날짜를 초안에서 빼고 실패한 날짜만 재시도할 수 있게 한다. */
  const save = async () => {
    const weekStartsOn = entries[0]?.date
    if (!weekStartsOn || saving.current || !pendingDates.length) return
    const token = sessionToken.current
    if (token !== getAccessToken()) {
      setDrafts({})
      setHistory([])
      pushToast('로그인 정보가 바뀌었어요. 편집 화면을 다시 열어 주세요.', 'error')
      return
    }
    saving.current = true
    setIsSaving(true)
    const applied: string[] = []
    const blocked: string[] = []
    const failures: string[] = []
    try {
      for (const date of [...pendingDates].sort()) {
        const store = usePlanStore.getState()
        if (!mounted.current || token !== getAccessToken() || store.entries[0]?.date !== weekStartsOn) return
        const entry = store.entries.find(day => day.date === date)
        if (!entry || entry.wornAt) {
          blocked.push(date)
          continue
        }
        const outfit = drafts[date]
        try {
          if (outfit) {
            await setEntry.mutateAsync({ weekStartsOn, date, outfitId: outfit.id, title: outfit.name, occasion: entry.occasion })
          } else {
            // 이전 버전에서 로컬에만 남은 코디도 동일한 비우기 동작을 지원한다.
            if (entry.outfitId && /^[a-f\d]{24}$/i.test(entry.outfitId)) await clearEntry.mutateAsync({ weekStartsOn, date })
            if (token === getAccessToken()) usePlanStore.getState().clearOutfit(date)
          }
          if (token !== getAccessToken()) return
          applied.push(date)
        } catch (error) {
          if (token !== getAccessToken()) return
          if (error instanceof GraphqlRequestError && error.code === 'PLANNER_WEAR_CONFIRMED') blocked.push(date)
          else failures.push(error instanceof Error ? error.message : '플래너를 저장하지 못했어요.')
        }
      }
      if (!mounted.current) return
      if (failures.length || blocked.length) {
        const summary = [applied.length && `${applied.length}일 저장`, blocked.length && `${blocked.length}일은 착용 완료로 제외`, failures.length && `${failures.length}일 다시 저장 필요`]
        const message = !applied.length && !blocked.length && failures.length === 1 ? failures[0] : `${summary.filter(Boolean).join(' · ')}.`
        pushToast(message, 'error')
      } else pushToast(`${applied.length}일의 코디 변경을 저장했어요.`, 'success')
    } finally {
      const resolved = new Set([...applied, ...blocked])
      if (mounted.current) {
        if (token !== getAccessToken()) {
          setDrafts({})
          setHistory([])
        } else if (resolved.size) {
          setDrafts(current => Object.fromEntries(Object.entries(current).filter(([date]) => !resolved.has(date))))
          setHistory(current => current.filter(step => !resolved.has(step.date)))
        }
        setIsSaving(false)
      }
      saving.current = false
    }
  }

  return { displayedEntries, activeEntry, pendingDates, isSaving, canUndo: history.length > 0, selectDate, stage, undo, save }
}
