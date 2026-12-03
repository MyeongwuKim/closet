import { CollectionSearchButton } from '../../../components/CollectionSearchButton'
import { OptionPickerField } from '../../../components/OptionPickerField'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Season } from '@closet/types'
import {
  ArrowRight,
  ChevronLeft,
  Images,
  Thermometer,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { seasonLabels, seasonOptions } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { useUiStore } from '../../../stores/useUiStore'
import { useClosetStore } from '../../closet/stores/useClosetStore'
import type { DateSortOrder } from '../../../components/DateSortButton'
import { useOutfitFilterOptions } from '../../../lib/catalogQueries'
import { LookbookFilters } from '../../lookbook/components/LookbookFilters'
import { usePlannerLocationWeather } from '../hooks/usePlannerLocationWeather'
import { OutfitFilterControls } from '../../lookbook/components/OutfitFilterControls'
import { useOutfitWearSummaries } from '../../lookbook/hooks/useOutfitWearSummaries'
import { findDuplicateOutfit } from '../../lookbook/utils/outfitComposition'
import { createPlannerComposerPath } from '../../lookbook/utils/outfitComposerNavigation'
import { useLookbookStore } from '../../lookbook/stores/useLookbookStore'
import {
  filterSavedOutfits,
  getVisibleOutfitStyleOptions,
} from '../../lookbook/utils/outfitFilters'
import {
  useClearPlannerEntryMutation,
  useSetPlannerEntryMutation,
} from '../api/plannerQueries'
import { getCurrentWeekStart, type PlanEntry } from '../data/weeklyPlan'
import { useRecentWearReminder } from '../hooks/useRecentWearReminder'
import { usePlanStore } from '../stores/usePlanStore'
import { PlannerWeeklyDateStrip } from './PlannerWeeklyBoard'
import { PlannerWeeklyOutfitDeck } from './PlannerWeeklyOutfitDeck'
import { hasPlanEntryOutfit } from '../utils/plannerItems'
import { PlannerOutfitGallery } from './PlannerOutfitGallery'
import { PlannerSaveIntent } from './PlannerSaveIntent'
import { useKoreaPlannerToday } from '../hooks/useKoreaPlannerToday'
import { getAccessToken } from '../../../lib/auth'

interface PlannerOutfitPickerProps {
  /** 지정하면 해당 날짜에만 배정한다. 생략하면 현재 주의 요일을 선택해 편집한다. */
  dayEntry?: PlanEntry
  onClose: () => void
  onAssigned?: () => void
  /** 날짜 상세처럼 이미 배경 스크롤을 잠근 화면 안에서는 끈다. */
  lockBodyScroll?: boolean
  initialConfirmWorn?: boolean
}

/** 코디북 검색과 날짜별 배정을 제공한다. 주간 편집은 날짜별 미리보기와 명시적 배정·해제를 구분하고 저장 후 다음 미정 날짜를 선택할 수 있다. 착용 완료 날짜는 편집할 수 없다. */
export function PlannerOutfitPicker({ dayEntry, onClose, onAssigned, lockBodyScroll = true, initialConfirmWorn = false }: PlannerOutfitPickerProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const items = useClosetStore((state) => state.items)
  const outfits = useLookbookStore((state) => state.outfits)
  const entries = usePlanStore((state) => state.entries)
  const clearOutfit = usePlanStore((state) => state.clearOutfit)
  const pushToast = useUiStore((state) => state.pushToast)
  const setPlannerEntry = useSetPlannerEntryMutation()
  const clearPlannerEntry = useClearPlannerEntryMutation()
  const { confirmRecentWear, isCheckingRecentWear } =
    useRecentWearReminder()
  const [activeWeekDate, setActiveWeekDate] = useState(entries[0]?.date ?? '')
  const [assignedWeekDate, setAssignedWeekDate] = useState<string | null>(null)
  const [activeStyle, setActiveStyle] = useState('all')
  const [activeSeason, setActiveSeason] = useState<Season | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeColor, setActiveColor] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<DateSortOrder>('latest')
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [filterByWeather, setFilterByWeather] = useState(false)
  const [isFacetPickerOpen, setIsFacetPickerOpen] = useState(false)
  const { data: filterOptions, isPending: isLoadingFilterOptions } = useOutfitFilterOptions()
  const today = useKoreaPlannerToday()
  const { weather } = usePlannerLocationWeather(today)
  const [saveIntent, setSaveIntent] = useState({ date: dayEntry?.date ?? '', confirmWorn: initialConfirmWorn })
  const wearSummaries = useOutfitWearSummaries(
    outfits.map((outfit) => outfit.id),
  )
  const activeEntry = dayEntry ?? entries.find((entry) => entry.date === activeWeekDate)
  const isWearConfirmed = Boolean(activeEntry?.wornAt)
  const hasAssignedOutfit = Boolean(activeEntry && hasPlanEntryOutfit(activeEntry))
  const isOutfitChangePending = isCheckingRecentWear || setPlannerEntry.isPending || clearPlannerEntry.isPending
  const confirmWorn = Boolean(activeEntry && activeEntry.date <= today && saveIntent.date === activeEntry.date && saveIntent.confirmWorn)
  const formattedDay = dayEntry
    ? new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' })
        .format(new Date(`${dayEntry.date}T00:00:00`))
    : null
  const dialogTitle = dayEntry ? '코디 고르기' : '주간 코디 편집'
  const isSavingDay = Boolean(dayEntry && setPlannerEntry.isPending)
  const visibleStyleOptions = getVisibleOutfitStyleOptions(outfits)
  const forecastMean = weather?.meanTemperatureC
  const todayTemperature = activeEntry?.date === today && forecastMean != null && Number.isFinite(forecastMean)
    ? forecastMean
    : null
  const weatherFilterActive = filterByWeather && todayTemperature != null
  const filteredOutfits = filterSavedOutfits({
    outfits,
    wardrobeItems: items,
    activeStyle,
    activeSeason,
    activeColor,
    searchQuery,
  })
  // 비교에는 카드에 표시하는 반올림 기온 대신 각 착용일의 실제 평균을 사용한다.
  const visibleOutfits = (weatherFilterActive
    ? filteredOutfits.filter((outfit) => wearSummaries.get(outfit.id)?.temperaturesC?.some(
        (temperature) => temperature >= todayTemperature - 3 && temperature < todayTemperature + 3,
      ))
    : filteredOutfits
  ).sort((first, second) => sortOrder === 'latest'
    ? second.createdAt.localeCompare(first.createdAt)
    : first.createdAt.localeCompare(second.createdAt))

  const isAssigned = (outfit: (typeof outfits)[number]) => Boolean(activeEntry?.outfitId && findDuplicateOutfit([outfit], activeEntry.itemIds))
  const focusedOutfit = visibleOutfits.find((outfit) => outfit.id === focusedId) ?? visibleOutfits.find(isAssigned) ?? visibleOutfits[0]
  // 미배정 날짜에서는 카드 덱의 첫 후보를 미리보기로 보여준다. 저장된 날짜는 실제 기록을 먼저 보여주며 카드를 넘긴 뒤에만 후보를 고른다.
  const weeklyPreview = !dayEntry && !isWearConfirmed
    ? visibleOutfits.find((outfit) => outfit.id === focusedId) ?? (!hasAssignedOutfit ? visibleOutfits[0] : undefined)
    : undefined
  const isWeeklySaved = !dayEntry && hasAssignedOutfit && assignedWeekDate === activeWeekDate && !weeklyPreview
  const availableDays = entries.filter((entry) => !entry.wornAt && !hasPlanEntryOutfit(entry))
  const nextUnassigned = availableDays.find((entry) => entry.date > activeWeekDate) ?? availableDays[0]
  const selectWeekDate = (date: string) => {
    if (isOutfitChangePending || date === activeWeekDate) return
    setActiveWeekDate(date)
    setFocusedId(null)
    setAssignedWeekDate(null)
  }
  const showCurrentWeeklyOutfit = () => {
    if (isOutfitChangePending) return
    setFocusedId(null)
    setAssignedWeekDate(null)
  }
  const previewWeeklyOutfit = (id: string) => {
    if (isOutfitChangePending || isWearConfirmed) return
    setAssignedWeekDate(null)
    setFocusedId(id)
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    if (lockBodyScroll) document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !isOutfitChangePending &&
        !useUiStore.getState().recentWearConfirmation
      ) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      if (lockBodyScroll) document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOutfitChangePending, lockBodyScroll, onClose])

  const chooseOutfit = async (outfit: (typeof outfits)[number]) => {
    if (!activeEntry || isWearConfirmed || isOutfitChangePending) return
    const { date, occasion } = activeEntry
    const weekStartsOn = dayEntry
      ? getCurrentWeekStart(new Date(`${date}T00:00:00`))
      : entries[0]?.date
    if (!weekStartsOn) return
    const sessionToken = getAccessToken()

    const confirmed = await confirmRecentWear({
      itemIds: outfit.layers.map((layer) => layer.wardrobeItemId),
      targetDate: date,
      confirmLabel: '그래도 추가',
      cancelLabel: '다른 코디 고르기',
    })
    if (!confirmed || sessionToken !== getAccessToken()) return

    try {
      await setPlannerEntry.mutateAsync({
        weekStartsOn,
        date,
        outfitId: outfit.id,
        title: outfit.name,
        occasion,
        ...(confirmWorn ? { confirmWorn: true } : {}),
      })
    } catch (error) {
      pushToast(error instanceof Error ? error.message : '플래너를 저장하지 못했어요.', 'error')
      return
    }

    if (sessionToken !== getAccessToken()) return
    if (dayEntry) {
      pushToast(confirmWorn ? '착용 기록을 남겼어요.' : `${formattedDay} 코디를 설정했어요.`, 'success')
      onAssigned?.()
      onClose()
    } else {
      setFocusedId(null)
      setAssignedWeekDate(date)
    }
  }

  /** 배정을 누른 시점의 날짜에서만 비우고, 요청 중 세션이 바뀌면 응답을 반영하지 않는다. */
  const removeOutfit = async () => {
    const weekStartsOn = entries[0]?.date
    if (dayEntry || !activeEntry || !weekStartsOn || !hasAssignedOutfit || isWearConfirmed || isOutfitChangePending) return

    const { date, outfitId } = activeEntry
    const sessionToken = getAccessToken()
    if (outfitId && /^[a-f\d]{24}$/i.test(outfitId)) {
      try {
        await clearPlannerEntry.mutateAsync({ weekStartsOn, date })
      } catch (error) {
        pushToast(
          error instanceof Error ? error.message : '플래너를 비우지 못했어요.',
          'error',
        )
        return
      }
    }
    if (sessionToken === getAccessToken()) {
      clearOutfit(date)
      setFocusedId(null)
      setAssignedWeekDate(null)
    }
  }

  const toggleSearch = () => {
    if (isSearchOpen) setSearchQuery('')
    setIsSearchOpen(!isSearchOpen)
  }

  const filterTools = (
    <div className="flex shrink-0 items-center gap-2" inert={isOutfitChangePending}>
      {!isWearConfirmed && outfits.length > 0 && (
        <CollectionSearchButton label="코디 검색" isOpen={isSearchOpen} onToggle={toggleSearch} />
      )}
      {!isWearConfirmed && outfits.length > 0 && (
        <LookbookFilters
          color={activeColor}
          colors={filterOptions?.colors ?? []}
          isLoading={isLoadingFilterOptions}
          sortOrder={sortOrder}
          onColorChange={setActiveColor}
          onSortChange={setSortOrder}
        />
      )}
    </div>
  )
  const facetControls = (
    <div inert={isOutfitChangePending}>
      <div className="planner-picker-filters">
        <div className="planner-picker-facets" aria-label="코디 필터">
          <div className="planner-picker-facet" data-active={activeSeason !== null}>
            <OptionPickerField compact showCompactLabel inDrawer label="계절" value={activeSeason ?? 'all'}
              options={[{ value: 'all', label: '전체' }, ...seasonOptions]} placeholder="전체"
              onChange={(value) => setActiveSeason(value === 'all' ? null : value as Season)}
              disabled={isOutfitChangePending} onOpenChange={setIsFacetPickerOpen} />
          </div>
          <div className="planner-picker-facet" data-active={activeStyle !== 'all'}>
            <OptionPickerField compact showCompactLabel inDrawer label="스타일" value={activeStyle}
              options={[{ value: 'all', label: '전체' }, ...visibleStyleOptions]} placeholder="전체"
              onChange={setActiveStyle} disabled={isOutfitChangePending} onOpenChange={setIsFacetPickerOpen} />
          </div>
        </div>
        {todayTemperature != null && (
          <button
            type="button"
            aria-pressed={weatherFilterActive}
            onClick={() => setFilterByWeather(!weatherFilterActive)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-medium ${weatherFilterActive ? 'border-accent bg-sage text-ink' : 'border-line bg-surface text-muted'}`}
          >
            <Thermometer size={16} aria-hidden="true" />
            오늘 기온 · 평균 {Math.round(todayTemperature)}℃
          </button>
        )}
      </div>
      <OutfitFilterControls
        showFacets={false}
        activeSeason={activeSeason}
        activeStyle={activeStyle}
        isSearchOpen={isSearchOpen}
        searchQuery={searchQuery}
        styleOptions={visibleStyleOptions}
        onSeasonChange={setActiveSeason}
        onStyleChange={setActiveStyle}
        onSearchChange={setSearchQuery}
      />
    </div>
  )
  const emptyFilteredOutfits = (
    <div className="mt-5 rounded-3xl border border-dashed border-line bg-surface p-8 text-center">
      <h3 className="font-semibold">
        {weatherFilterActive
          ? '오늘과 비슷한 기온에 입은 코디가 없어요'
          : searchQuery.trim()
            ? '검색 결과가 없어요'
            : activeSeason
              ? `${seasonLabels[activeSeason]} 코디가 없어요`
              : activeStyle !== 'all'
                ? `${getOutfitStyleLabel(activeStyle)} 코디가 없어요`
                : '조건에 맞는 코디가 없어요'}
      </h3>
      <p className="mt-2 text-sm text-muted">
        다른 필터나 검색어로 다시 찾아보세요.
      </p>
    </div>
  )

  const emptyCatalogOutfits = (
    <div className="mt-5 rounded-3xl border border-dashed border-line bg-surface p-8 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-sage">
        <Images size={22} />
      </span>
      <h3 className="mt-4 font-semibold">
        먼저 코디북에 코디를 저장해주세요
      </h3>
      <p className="mt-2 text-sm text-muted">
        {dayEntry ? '저장한 코디를 선택한 날짜에 바로 넣을 수 있어요.' : '저장한 코디를 요일별로 빠르게 배치할 수 있어요.'}
      </p>
      <button
        type="button"
        onClick={() => navigate(activeEntry
          ? createPlannerComposerPath(activeEntry.date, `${location.pathname}${location.search}`)
          : '/lookbook/new')}
        className="mt-5 rounded-full bg-accent px-5 py-2.5 text-sm font-bold text-white"
      >
        코디 만들기
      </button>
    </div>
  )

  return createPortal(
    <section
      className="classification-page-enter fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={dialogTitle}
      inert={isFacetPickerOpen}
    >
      <header className="shrink-0 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-4xl items-center gap-3 px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            disabled={isOutfitChangePending}
            className="flex size-11 items-center justify-center rounded-full hover:bg-surface disabled:opacity-50"
            aria-label={dayEntry ? '코디 고르기 닫기' : '주간 옷 설정 닫기'}
            autoFocus
          >
            <ChevronLeft size={25} />
          </button>
          <div>
            <h1 className="text-lg font-semibold">{dialogTitle}</h1>
            <p className="text-xs text-muted">
              {dayEntry ? '코디북에 저장한 코디를 골라주세요.' : '날짜를 고르고 착장을 채워보세요.'}
            </p>
          </div>
          {!dayEntry && <button type="button" disabled={isOutfitChangePending} onClick={onClose}
            className="ml-auto min-h-11 shrink-0 px-2 text-sm font-semibold text-accent disabled:opacity-50">편집 끝내기</button>}
        </div>
      </header>

      <div className={`min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 ${dayEntry ? 'py-5' : 'py-3'}`}>
        <div className={dayEntry ? "mx-auto max-w-4xl" : "planner-week-editor-content mx-auto"}>
          {!dayEntry && <>
            <PlannerWeeklyDateStrip entries={entries} items={items} activeDate={activeWeekDate} assignedDate={assignedWeekDate}
              disabled={isOutfitChangePending} onSelect={selectWeekDate} />
            {activeEntry && <PlannerWeeklyOutfitDeck key={activeEntry.date}
              entry={activeEntry} outfits={visibleOutfits} items={items} previewId={weeklyPreview?.id} saved={isWeeklySaved}
              isAssigned={isAssigned} wearSummaries={wearSummaries} disabled={isOutfitChangePending} hasCatalogOutfits={outfits.length > 0}
              onPreview={previewWeeklyOutfit} onShowCurrent={showCurrentWeeklyOutfit} onClear={() => void removeOutfit()}
              tools={filterTools} filters={facetControls}
              saveIntent={<PlannerSaveIntent date={activeEntry.date} today={today} confirmWorn={confirmWorn}
                disabled={isOutfitChangePending} onChange={(value) => setSaveIntent({ date: activeEntry.date, confirmWorn: value })} />}
              emptyState={outfits.length === 0 ? emptyCatalogOutfits : emptyFilteredOutfits} />}
          </>}

          {dayEntry && <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">
                {`${formattedDay}에 ${confirmWorn || isWearConfirmed ? '입은' : '넣을'} 코디`}
              </h2>
              {(isWearConfirmed || confirmWorn) && <p className="mt-1 text-sm text-muted">
                {isWearConfirmed ? '실제로 입은 코디가 기록되어 있어요.' : '코디를 고르면 착용 기록으로 저장해요.'}
              </p>}
            </div>
            {filterTools}
          </div>}

          {dayEntry && !isWearConfirmed && activeEntry && outfits.length > 0 && <PlannerSaveIntent date={activeEntry.date} today={today}
            confirmWorn={confirmWorn} disabled={isOutfitChangePending}
            onChange={(value) => setSaveIntent({ date: activeEntry.date, confirmWorn: value })} />}

          {dayEntry && (isWearConfirmed ? (
            <div className="mt-5 rounded-3xl border border-line bg-surface p-5">
              <h3 className="font-bold text-ink">착용 완료</h3>
              <p className="mt-1 text-sm text-muted">코디를 바꾸거나 비우려면 날짜 상세에서 먼저 착용을 취소해주세요.</p>
            </div>
          ) : outfits.length === 0 ? emptyCatalogOutfits : (
            <>
              {facetControls}
              {visibleOutfits.length === 0 ? emptyFilteredOutfits : focusedOutfit && (
                <PlannerOutfitGallery outfits={visibleOutfits} items={items} focusedId={focusedOutfit.id}
                  onFocus={setFocusedId} isAssigned={isAssigned} wearSummaries={wearSummaries} disabled={isOutfitChangePending} />
              )}
            </>
          ))}

        </div>
      </div>
      {!dayEntry && activeEntry && (
        <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="planner-week-editor-content mx-auto flex items-center gap-3">
            <div className="min-w-0 flex-1" aria-live="polite">
              <strong className="block truncate text-sm">
                {isWeeklySaved ? `${activeEntry.dayLabel}요일 ${isWearConfirmed ? '착용 기록 저장' : '배정'} 완료` : isWearConfirmed ? '이미 착용을 완료했어요' : weeklyPreview ? weeklyPreview.name : `${activeEntry.dayLabel}요일 코디 선택 중`}
              </strong>
              <span className="block text-xs text-muted">{isWeeklySaved ? nextUnassigned ? '다음 미정 날짜로 이어서 편집해요.' : '이번 주의 코디를 모두 담았어요.'
                : isWearConfirmed ? '다른 날짜를 골라주세요.' : weeklyPreview ? '배정하기 전 미리보기예요.' : '다른 코디를 골라보세요.'}</span>
            </div>
            {(isWeeklySaved || isWearConfirmed) ? (
              <button type="button" disabled={isOutfitChangePending} onClick={() => nextUnassigned ? selectWeekDate(nextUnassigned.date) : onClose()}
                className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-bold text-white disabled:opacity-50">
                {nextUnassigned ? '다음 미정일' : '편집 완료'} <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" disabled={isOutfitChangePending || !weeklyPreview} onClick={() => weeklyPreview && void chooseOutfit(weeklyPreview)}
                className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-bold text-white disabled:opacity-50">
                {isOutfitChangePending ? '저장 중…' : confirmWorn ? '착용 기록 저장' : `${activeEntry.dayLabel}요일에 담기`} <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      )}
      {dayEntry && !isWearConfirmed && focusedOutfit && (
        <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-xs text-muted">선택한 코디</span>
              <strong className="block truncate text-sm">{focusedOutfit.name}</strong>
            </div>
            <button type="button" disabled={isOutfitChangePending} onClick={() => void chooseOutfit(focusedOutfit)}
              className="min-h-12 shrink-0 rounded-xl bg-accent px-5 text-sm font-bold text-white disabled:opacity-50">
              {isSavingDay ? '저장 중…' : confirmWorn ? '착용 기록 저장' : `${formattedDay}에 담기`}
            </button>
          </div>
        </footer>
      )}
    </section>,
    document.body,
  )
}
