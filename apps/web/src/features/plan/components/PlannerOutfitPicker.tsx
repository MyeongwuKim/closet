import { CheckboxField } from '../../../components/CheckboxField'
import { CollectionSearchButton } from '../../../components/CollectionSearchButton'
import { OptionPickerField } from '../../../components/OptionPickerField'
import { useCallback, useEffect, useState } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { createPortal } from 'react-dom'
import type { Season } from '@closet/types'
import {
  ChevronLeft,
  Images,
  Info,
  Undo2,
} from 'lucide-react'
import { useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { seasonLabels, seasonOptions } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { useUiStore } from '../../../stores/useUiStore'
import { useClosetStore } from '../../closet/stores/useClosetStore'
import type { DateSortOrder } from '../../../components/DateSortButton'
import { useOutfitFilterOptions } from '../../../lib/catalogQueries'
import { trapDialogFocus } from '../../../lib/dialogFocus'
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
import { useSetPlannerEntryMutation } from '../api/plannerQueries'
import { getCurrentWeekStart, type PlanEntry } from '../data/weeklyPlan'
import { usePlanStore } from '../stores/usePlanStore'
import { PlannerWeeklyDateStrip } from './PlannerWeeklyBoard'
import { PlannerWeeklyOutfitGrid } from './PlannerWeeklyOutfitGrid'
import { PlannerOutfitCompositionSheet } from './PlannerOutfitCompositionSheet'
import { useWeeklyOutfitDraft } from '../hooks/useWeeklyOutfitDraft'
import { getSavedOutfitItems } from '../../lookbook/utils/savedOutfitItems'
import { hasPlanEntryOutfit } from '../utils/plannerItems'
import { PlannerOutfitGallery } from './PlannerOutfitGallery'
import { useKoreaPlannerToday } from '../hooks/useKoreaPlannerToday'
import { getAccessToken } from '../../../lib/auth'
import { OutfitDetailModal } from '../../lookbook/components/OutfitDetailModal'
import type { SavedOutfit } from '../../lookbook/types'
import { OutfitWearRecords } from '../../wear-history/components/OutfitWearRecords'

interface PlannerOutfitPickerProps {
  /** 지정하면 해당 날짜에만 배정한다. 생략하면 현재 주의 요일을 선택해 편집한다. */
  dayEntry?: PlanEntry
  onClose: () => void
  onAssigned?: () => void
  /** 날짜 상세처럼 이미 배경 스크롤을 잠근 화면 안에서는 끈다. */
  lockBodyScroll?: boolean
  initialConfirmWorn?: boolean
}

/** 하루 코디 선택은 즉시 배정하고, 주간 편집은 날짜별 초안을 모아 한 번에 예정으로 저장한다. 검색과 필터는 두 화면에서 공유한다. */
export function PlannerOutfitPicker({ dayEntry, onClose, onAssigned, lockBodyScroll = true, initialConfirmWorn = false }: PlannerOutfitPickerProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const items = useClosetStore((state) => state.items)
  const outfits = useLookbookStore((state) => state.outfits)
  const entries = usePlanStore((state) => state.entries)
  const pushToast = useUiStore((state) => state.pushToast)
  const setPlannerEntry = useSetPlannerEntryMutation()
  const weekly = useWeeklyOutfitDraft(entries)
  const [composition, setComposition] = useState<{ outfit: SavedOutfit; candidate: boolean } | null>(null)
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null)
  const [activeStyle, setActiveStyle] = useState('all')
  const [activeSeason, setActiveSeason] = useState<Season | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeColor, setActiveColor] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<DateSortOrder>('latest')
  const [detailOutfit, setDetailOutfit] = useState<SavedOutfit | null>(null)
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
  const activeEntry = dayEntry ?? weekly.activeEntry
  const isWearConfirmed = Boolean(activeEntry?.wornAt)
  const hasAssignedOutfit = Boolean(activeEntry && hasPlanEntryOutfit(activeEntry))
  const isOutfitChangePending = setPlannerEntry.isPending || weekly.isSaving
  const confirmWorn = Boolean(dayEntry && dayEntry.date <= today && saveIntent.date === dayEntry.date && saveIntent.confirmWorn)
  const formattedDay = dayEntry
    ? new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' })
        .format(new Date(`${dayEntry.date}T00:00:00`))
    : null
  const dialogTitle = dayEntry ? '코디 고르기' : '주간 코디 편집'
  const isSavingDay = Boolean(dayEntry && setPlannerEntry.isPending)
  const visibleStyleOptions = getVisibleOutfitStyleOptions(outfits)
  const forecastMean = weather?.meanTemperatureC
  const includesToday = dayEntry ? dayEntry.date === today : entries.some(entry => entry.date === today)
  const todayTemperature = includesToday && forecastMean != null && Number.isFinite(forecastMean)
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
  /** 날짜 칸에서 연 구성은 그날 저장됐거나 초안으로 담긴 옷을 사용한다. */
  const openCurrentComposition = () => {
    if (!activeEntry || !hasAssignedOutfit) return
    setComposition({ candidate: false, outfit: {
      id: activeEntry.outfitId ?? activeEntry.date,
      name: activeEntry.title || '저장한 코디',
      style: activeEntry.outfitStyle ?? '',
      seasons: [],
      layers: activeEntry.outfitLayers ?? activeEntry.itemIds.map((wardrobeItemId, order) => ({ wardrobeItemId, order })),
      outfitItems: activeEntry.outfitItems,
      previewImageUrl: activeEntry.previewImageUrl,
      createdAt: activeEntry.date,
    } })
  }

  const pendingCount = weekly.pendingDates.length
  const selectedWeeklyId = visibleOutfits.find(outfit => outfit.id === activeEntry?.outfitId
    || (outfit.name === activeEntry?.title && isAssigned(outfit)))?.id
  // 브라우저 뒤로가기나 다른 화면으로 이동할 때도 저장 대기 중인 날짜를 보호한다.
  const routeBlocker = useBlocker(({ currentLocation, nextLocation }) => !dayEntry && pendingCount > 0
    && nextLocation.pathname !== '/login'
    && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash))
  useEffect(() => {
    if (routeBlocker.state === 'blocked' && !weekly.isSaving && !pendingCount) routeBlocker.proceed()
  }, [routeBlocker, weekly.isSaving, pendingCount])
  useEffect(() => {
    if (dayEntry || !pendingCount) return
    const confirmUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', confirmUnload)
    return () => window.removeEventListener('beforeunload', confirmUnload)
  }, [dayEntry, pendingCount])
  /** 닫기와 코디 만들기는 저장 대기 중인 날짜가 있으면 폐기를 확인한다. */
  const requestLeave = useCallback((action: () => void) => {
    if (isOutfitChangePending) return
    if (!dayEntry && pendingCount) setLeaveAction(() => action)
    else action()
  }, [dayEntry, isOutfitChangePending, pendingCount])

  useEffect(() => {
    if (!lockBodyScroll) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [lockBodyScroll])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || composition || isFacetPickerOpen || isOutfitChangePending) return
      if (detailOutfit) setDetailOutfit(null)
      else if (routeBlocker.state === 'blocked') routeBlocker.reset()
      else if (leaveAction) setLeaveAction(null)
      else requestLeave(onClose)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [composition, detailOutfit, isFacetPickerOpen, isOutfitChangePending, leaveAction, onClose, requestLeave, routeBlocker])

  const chooseOutfit = async (outfit: (typeof outfits)[number]) => {
    if (!dayEntry || isWearConfirmed || isOutfitChangePending) return
    const { date, occasion } = dayEntry
    const weekStartsOn = getCurrentWeekStart(new Date(`${date}T00:00:00`))
    const sessionToken = getAccessToken()

    if (sessionToken !== getAccessToken()) return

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
    pushToast(confirmWorn ? '착용 기록을 남겼어요.' : `${formattedDay} 코디를 설정했어요.`, 'success')
    onAssigned?.()
    onClose()
  }

  const toggleSearch = () => {
    if (isSearchOpen) setSearchQuery('')
    setIsSearchOpen(!isSearchOpen)
  }

  const filterTools = (
    <div className="flex shrink-0 items-center gap-2" inert={isOutfitChangePending}>
      {(!dayEntry || !isWearConfirmed) && outfits.length > 0 && (
        <CollectionSearchButton label="코디 검색" isOpen={isSearchOpen} onToggle={toggleSearch} />
      )}
      {(!dayEntry || !isWearConfirmed) && outfits.length > 0 && (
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
          <CheckboxField checked={weatherFilterActive} onChange={setFilterByWeather} disabled={isOutfitChangePending}>
            오늘 기온 · 평균 {Math.round(todayTemperature)}℃
          </CheckboxField>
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
        코디북에 저장된 코디가 없어요
      </h3>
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
    <>
    <section
      className="classification-page-enter fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={dialogTitle}
      onKeyDown={(event) => {
        if (event.key === 'Tab' && (event.target as HTMLElement).closest('[role="dialog"], [role="alertdialog"]') === event.currentTarget) {
          trapDialogFocus(event, event.currentTarget)
        }
      }}
      inert={isFacetPickerOpen || detailOutfit !== null || Boolean(leaveAction) || routeBlocker.state === 'blocked'}
    >
      <header className={`shrink-0 border-b border-line ${dayEntry ? 'bg-canvas/95 backdrop-blur' : 'bg-canvas'}`}>
        <div className="mx-auto flex min-h-16 max-w-4xl items-center gap-3 px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => requestLeave(onClose)}
            disabled={isOutfitChangePending}
            className="flex size-11 items-center justify-center rounded-full hover:bg-surface disabled:opacity-50"
            aria-label={dayEntry ? '코디 고르기 닫기' : '주간 옷 설정 닫기'}
            autoFocus
          >
            <ChevronLeft size={25} />
          </button>
          <div>
            <h1 className="text-lg font-semibold">{dialogTitle}</h1>
            {dayEntry && <p className="text-xs text-muted">코디북에서 고르세요.</p>}
          </div>
        </div>
      </header>

      {!dayEntry && <div className="planner-week-date-header shrink-0 border-b border-line bg-canvas px-4 pt-3 sm:px-6" data-planner-week-date-header>
        <div className="planner-week-editor-content mx-auto">
          <PlannerWeeklyDateStrip entries={weekly.displayedEntries} items={items} activeDate={weekly.activeEntry?.date} pendingDates={weekly.pendingDates}
            disabled={isOutfitChangePending} onSelect={weekly.selectDate} />
        </div>
      </div>}
      {!dayEntry && <div className="shrink-0 border-b border-line bg-surface px-4 sm:px-6">
        <div className="planner-week-editor-content planner-week-target mx-auto" role="region" aria-label="선택 날짜 착장">
          <div className="min-w-0 flex-1" aria-live="polite">
            <h2 className="truncate text-base font-semibold">{activeEntry ? `${Number(activeEntry.date.slice(5, 7))}/${activeEntry.dayNumber} ${activeEntry.dayLabel}요일${isWearConfirmed ? ' · 착용 완료' : '에 담기'}` : '이번 주 배정 확인'}</h2>
            <p className="mt-1 truncate text-xs text-muted" title={hasAssignedOutfit ? activeEntry?.title : undefined}>
              {isWearConfirmed ? '날짜 상세에서 착용을 취소하면 편집할 수 있어요.'
                : hasAssignedOutfit ? `현재 코디 · ${activeEntry?.title || '저장한 코디'}`
                  : activeEntry ? '코디를 담으면 다음 빈 날짜가 선택돼요.' : '수정할 요일을 선택하세요.'}
            </p>
          </div>
          {hasAssignedOutfit && <button type="button" onClick={openCurrentComposition} disabled={isOutfitChangePending}
            className="min-h-11 shrink-0 px-1 text-xs font-semibold text-accent">구성 보기</button>}
          {hasAssignedOutfit && !isWearConfirmed && <button type="button" onClick={() => weekly.stage(null)} disabled={isOutfitChangePending}
            className="min-h-11 shrink-0 px-1 text-xs font-semibold text-accent" aria-label="코디 비우기">비우기</button>}
        </div>
      </div>}
      <div data-planner-picker-scroll className={`min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 ${dayEntry ? 'overflow-x-hidden py-5' : 'overflow-x-hidden py-3'}`}>
        <div className={dayEntry ? "planner-day-picker-content mx-auto max-w-4xl" : "planner-week-editor-content mx-auto"}
          data-has-weather={dayEntry && todayTemperature != null ? true : undefined}>
          {!dayEntry && <>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">코디북</h2>
              {filterTools}
            </div>
            {outfits.length > 0 && facetControls}
            {visibleOutfits.length > 0 && <>
              <p className="my-2 flex items-center gap-1.5 text-xs text-muted"><Info size={14} aria-hidden="true" /> 구성 보기 · 사진을 누르면 선택한 날짜에 담겨요.</p>
              <PlannerWeeklyOutfitGrid outfits={visibleOutfits} items={items} selectedId={selectedWeeklyId}
                canAssign={Boolean(activeEntry && !isWearConfirmed)} disabled={isOutfitChangePending}
                onAssign={weekly.stage} onOpenComposition={outfit => setComposition({ outfit, candidate: true })} />
            </>}
            {visibleOutfits.length === 0 && (outfits.length ? emptyFilteredOutfits : emptyCatalogOutfits)}
          </>}

          {dayEntry && <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold">
                {`${formattedDay}에 ${confirmWorn || isWearConfirmed ? '입은' : '넣을'} 코디`}
              </h2>
              {isWearConfirmed && <p className="mt-1 text-sm text-muted">실제로 입은 코디가 기록되어 있어요.</p>}
            </div>
            {filterTools}
          </div>}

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
      {!dayEntry && (
        <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="planner-week-editor-content mx-auto flex items-center gap-2">
            <div className="min-w-0 flex-1" aria-live="polite">
              <strong className="block text-sm">{pendingCount ? `${pendingCount}일 변경 대기` : '저장할 변경 없음'}</strong>
            </div>
            <button type="button" disabled={isOutfitChangePending || !weekly.canUndo} onClick={weekly.undo}
              className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-xs font-semibold text-accent disabled:invisible">
              <Undo2 size={15} aria-hidden="true" /> 되돌리기
            </button>
            <button type="button" disabled={isOutfitChangePending || !pendingCount} onClick={() => void weekly.save()}
              className="min-h-11 shrink-0 rounded-xl bg-ink px-3 text-xs font-bold text-white disabled:opacity-45">
              {weekly.isSaving ? '저장 중…' : '변경사항 저장'}
            </button>
          </div>
        </footer>
      )}
      {dayEntry && !isWearConfirmed && focusedOutfit && (
        <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-xl flex-wrap items-center gap-x-3 gap-y-1">
            <div className="min-w-0 flex-1 basis-36">
              <strong className="block truncate text-sm" title={focusedOutfit.name}>{focusedOutfit.name}</strong>
              {/* 이미 입은 경우에만 예정 대신 착용을 함께 기록한다. 미래 날짜는 선택할 수 없다. */}
              {dayEntry.date <= today ? (
                <CheckboxField checked={confirmWorn} disabled={isOutfitChangePending}
                  onChange={(value) => setSaveIntent({ date: dayEntry.date, confirmWorn: value })}>
                  이미 입었어요
                </CheckboxField>
              ) : <span className="block text-xs text-muted">선택한 코디</span>}
            </div>
            <button type="button" disabled={isOutfitChangePending} onClick={() => void chooseOutfit(focusedOutfit)}
              className="min-h-12 max-w-full shrink-0 rounded-xl bg-accent px-4 text-sm font-bold text-white disabled:opacity-50">
              {isSavingDay ? '저장 중…' : confirmWorn ? '착용 기록 저장' : `${formattedDay}에 담기`}
            </button>
          </div>
        </footer>
      )}
    </section>
    {composition && <PlannerOutfitCompositionSheet name={composition.outfit.name} items={getSavedOutfitItems(composition.outfit, items)}
      dayLabel={activeEntry?.dayLabel} onClose={() => setComposition(null)}
      onOpenDetail={() => { setDetailOutfit(composition.outfit); setComposition(null) }}
      onAssign={composition.candidate && activeEntry && !isWearConfirmed && activeEntry.outfitId !== composition.outfit.id ? () => {
        weekly.stage(composition.outfit)
        setComposition(null)
      } : undefined} />}
    {(leaveAction || routeBlocker.state === 'blocked') && <ConfirmDialog tone="accent" title="저장하지 않고 나갈까요?"
      description={`${pendingCount}일의 코디 변경이 아직 저장되지 않았어요.`} cancelLabel="계속 편집" confirmLabel="저장 없이 나가기"
      isPending={weekly.isSaving} pendingLabel="저장 중…"
      onCancel={() => {
        if (routeBlocker.state === 'blocked') routeBlocker.reset()
        setLeaveAction(null)
      }} onConfirm={() => {
        if (routeBlocker.state === 'blocked') routeBlocker.proceed()
        else leaveAction?.()
        setLeaveAction(null)
      }} />}
    {detailOutfit && <OutfitDetailModal key={detailOutfit.id} outfit={detailOutfit} items={items} readOnly showSavedReadView trapFocus
      backLabel="주간 코디 편집으로 돌아가기" wearSummary={wearSummaries.get(detailOutfit.id)}
      readDetails={<OutfitWearRecords itemIds={detailOutfit.layers.map((layer) => layer.wardrobeItemId).sort()} />}
      onClose={() => setDetailOutfit(null)} />}
    </>,
    document.body,
  )
}
