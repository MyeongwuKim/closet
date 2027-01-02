import type { Season } from '@closet/types'
import { useSearchParams } from 'react-router-dom'
import { CatalogCardSkeletonGrid } from '../CatalogCardSkeletonGrid'
import { CatalogScrollRegion } from '../CatalogScrollRegion'
import { CatalogSearchField } from '../CatalogSearchField'
import { CollectionHeading } from '../CollectionHeading'
import { SeasonFilter } from '../SeasonFilter'
import { WardrobeCabinet } from '../WardrobeCabinet'
import { seasonLabels } from '../../constants/seasons'
import { outfitStyleOptions } from '../../constants/styleOptions'
import { LookbookArchiveFilters } from '../../features/lookbook/components/LookbookArchiveFilters'
import { LookbookPageHeader } from '../../features/lookbook/components/LookbookPageHeader'
import { ClosetFilterSelection } from '../../features/closet/components/ClosetFilterSelection'
import { ClosetCategoryFilter } from '../../features/closet/components/ClosetCategoryFilter'
import { readWardrobeFilterSelection } from '../../features/closet/utils/wardrobeFilters'
import { MobileOutfitRecommendation } from '../../features/plan/components/OutfitRecommendationActions'
import { PlanPeriodSkeleton } from '../../features/plan/components/PlanPeriodSkeleton'
import { PlanWeekBoardHeader } from '../../features/plan/components/PlanWeekBoardHeader'
import '../../features/settings/components/SettingsDrawerList.css'
import '../../features/settings/components/StyleProfile.css'

const block = 'rounded-full bg-line/50'

/** 플래너 코드가 내려오는 동안 선택한 하루·주간·월간 보기의 상단 조작과 기간 영역을 표시한다. */
export function PlanRouteSkeleton() {
  const [searchParams] = useSearchParams()
  const requestedView = searchParams.get('view')
  const viewMode = requestedView === 'week' || requestedView === 'month'
    ? requestedView
    : 'today'

  return (
    <section
      className={`plan-page mx-auto w-full max-w-3xl ${viewMode === 'today' ? 'plan-today-page' : 'plan-overview-page'}`}
      aria-busy="true"
    >
      <MobileOutfitRecommendation disabledReason="플래너를 불러오고 있어요." />
      <div className="planner-toolbar">
        <CollectionHeading title="플래너"
          titleAccessory={<span className="block h-11 w-14 motion-safe:animate-pulse rounded-full bg-line/40" aria-hidden="true" />} />
        <div className="studio-segmented plan-view-tabs mt-3 flex gap-1 motion-safe:animate-pulse sm:mt-6" data-selected="false" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => <span className="h-11 flex-1 rounded-lg bg-surface/65" key={index} />)}
        </div>
      </div>
      {viewMode !== 'today' && <div className="plan-period-header mt-4 flex items-center justify-between gap-3 pb-1 sm:mt-6" data-view-mode={viewMode} aria-hidden="true">
        <span className="min-w-0 animate-pulse">
          <span className={`block h-3 w-30 ${block}`} />
          <span className={`mt-1.5 block h-7 max-w-full ${viewMode === 'week' ? 'w-34' : 'w-24'} ${block}`} />
          {viewMode === 'week' && <span className={`mt-1 block h-2.5 w-16 ${block}`} />}
        </span>
        <span className="flex shrink-0 gap-1 sm:gap-2">
          <span className="h-11 w-13 rounded-full bg-line/40" />
          <span className="size-11 rounded-full bg-line/40" />
          <span className="size-11 rounded-full bg-line/40" />
        </span>
      </div>}
      {viewMode === 'week' && <PlanWeekBoardHeader />}
      <PlanPeriodSkeleton viewMode={viewMode} />
      {viewMode === 'today' && <div className="plan-gallery-toolbar" aria-hidden="true" />}
    </section>
  )
}

/** 코드 로딩 중에도 실제 계절·필터 행과 목록 컨테이너를 사용한다. URL 조건이 차지하는 검색·결과 안내 공간도 미리 둔다. */
function CatalogRouteSkeleton({ variant }: { variant: 'wardrobe' | 'outfit' }) {
  const [searchParams] = useSearchParams()
  const isWardrobe = variant === 'wardrobe'
  const requestedSeason = searchParams.get('season')
  const activeSeason = isWardrobe && requestedSeason && requestedSeason in seasonLabels ? requestedSeason as Season : null
  const searchQuery = isWardrobe ? searchParams.get('q') ?? '' : ''
  const filterSelection = readWardrobeFilterSelection(searchParams)
  const ignoreChange = () => undefined
  const catalog = (
    <CatalogScrollRegion label={isWardrobe ? '옷장 화면 로딩 중' : '코디북 화면 로딩 중'} resetKey="loading">
      <WardrobeCabinet
        label={isWardrobe ? (activeSeason ? `${seasonLabels[activeSeason]}에 입는 옷` : '전체 옷장') : '모아둔 코디'}
        countLabel="불러오는 중"
        showToolbar={false}
      >
        {isWardrobe && (searchQuery.trim() || filterSelection.some((item) => item.kind === 'tag')) && (
          <p className="mt-4 px-1 text-xs font-bold text-muted">검색 결과를 불러오는 중</p>
        )}
        <CatalogCardSkeletonGrid variant={variant} archive={variant === 'outfit' && !searchParams.has('wearTemperature')} />
      </WardrobeCabinet>
    </CatalogScrollRegion>
  )

  return (
    <section className={isWardrobe ? 'closet-page' : 'lookbook-page'} aria-busy="true">
      {isWardrobe ? (
        <>
          <MobileOutfitRecommendation disabledReason="옷장을 불러오고 있어요." />
          <div className="contents" inert><SeasonFilter presentation="closet" className="mt-1" value={activeSeason} onChange={ignoreChange} /></div>
          <div className="closet-catalog">
            <div className="closet-filter-row mt-2 flex min-h-10 items-center gap-2" aria-hidden="true">
              <ClosetCategoryFilter presentation="catalog" className="min-w-0 flex-1" category={null} subcategory={null}
                availableCategories={[]} availableSubcategories={[]} isLoading onCategoryChange={ignoreChange} onSubcategoryChange={ignoreChange} />
            </div>
            <header className="closet-results-toolbar">
              <h1 className="sr-only">내 옷장</h1>
              <div className="closet-results-context"><span className="closet-results-count">불러오는 중</span></div>
              <div className="closet-results-actions" aria-hidden="true">
                <span className="block h-11 w-[88px] rounded-full bg-line/45" />
                <span className="block size-11 rounded-full bg-line/45" />
              </div>
            </header>
            <div className="contents" inert><CatalogSearchField isOpen={Boolean(searchQuery.trim())} value={searchQuery} onChange={ignoreChange} label="옷장 검색 준비 중" placeholder="이름, 브랜드, 종류, 색상 검색" /></div>
            <div className="contents" inert><ClosetFilterSelection selection={filterSelection} colors={[]} onToggle={ignoreChange} label="적용한 옷장 필터 준비 중" /></div>
            {catalog}
          </div>
        </>
      ) : (
        <>
          <div className="contents" inert>
            <LookbookArchiveFilters activeSeason={null} activeStyle="all" isSearchOpen={false} searchQuery=""
              styleOptions={outfitStyleOptions} onSeasonChange={ignoreChange} onStyleChange={ignoreChange}
              onSearchChange={ignoreChange} gallerySelected={false} onGalleryChange={ignoreChange} galleryDisabled />
            <LookbookPageHeader countLabel="불러오는 중" isSearchOpen={false} onToggleSearch={ignoreChange} onCreate={ignoreChange}
              filterControl={<span className="block size-11 rounded-full bg-line/45" aria-hidden="true" />} />
          </div>
          {searchParams.get('items') && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3" aria-hidden="true">
              <span className="h-4 flex-1 animate-pulse rounded-full bg-line/40" /><span className="size-8 shrink-0 rounded-full bg-line/30" />
            </div>
          )}
          {catalog}
        </>
      )}
    </section>
  )
}

/** 옷장 코드 로딩 중에도 URL의 검색·계절과 카테고리 행에 맞춰 사진 카드의 시작 위치를 유지한다. */
export function ClosetRouteSkeleton() {
  return <CatalogRouteSkeleton variant="wardrobe" />
}

/** 코디북의 실제 필터·보기 전환 배치를 재사용하고, 그 아래 표지 위치에 코드 로딩 카드를 표시한다. */
export function LookbookRouteSkeleton() {
  return <CatalogRouteSkeleton variant="outfit" />
}

/** 설정 코드 로딩 중 AI 룩북 프로필 카드와 세 메뉴 그룹의 자리를 유지한다. */
export function SettingsRouteSkeleton() {
  return (
    <section className="settings-page" aria-busy="true">
      <CollectionHeading title="설정" />
      <div className="settings-menu motion-safe:animate-pulse" role="status" aria-label="설정 화면을 불러오는 중">
        <span className="sr-only">설정 화면을 불러오는 중</span>
        <div className="settings-profile-card" aria-hidden="true">
          <span className="settings-profile-icon" />
          <span className="flex-1"><span className={`block h-5 w-28 ${block}`} /><span className={`mt-2 block h-3 w-40 max-w-full ${block}`} /></span>
          <span className="size-5 rounded-full bg-line/40" />
        </div>
        {[{ label: '옷장 및 AI', kind: 'wardrobe' }, { label: '알림 및 환경', kind: 'environment' }, { label: '계정 및 앱', kind: 'account' }].map(({ label, kind }) => (
          <div className="settings-menu-group" data-group={kind} key={label}>
            <span className="settings-menu-heading block" aria-hidden="true">{label}</span>
            <div className="settings-menu-card" aria-hidden="true">
              {Array.from({ length: 2 }, (_, index) => (
                <div className="settings-menu-row" key={index}>
                  <span className="settings-menu-icon size-6 shrink-0 rounded-lg bg-line/40" />
                  <span className={`block h-4 w-36 max-w-full flex-1 ${block}`} />
                  <span className="settings-menu-arrow size-4 rounded-full bg-line/40" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** 프로필 상세 조회 중 미리보기·입력·핏과 하단 저장 위치를 유지한다. */
export function StyleProfileRouteSkeleton() {
  return (
    <section className="fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas" role="status" aria-label="AI 룩북 프로필을 불러오는 중">
      <span className="sr-only">AI 룩북 프로필을 불러오는 중</span>
      <header className="shrink-0 border-b border-line px-5 py-3" aria-hidden="true">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <span className="size-10 rounded-full bg-line/40" />
          <span className={`block h-6 w-35 ${block}`} />
        </div>
      </header>
      <div className="style-profile-form motion-safe:animate-pulse" aria-hidden="true">
        <div className="style-profile-scroll">
          <div className="style-profile-body">
            <div className="style-profile-preview-dock">
              <div className="style-profile-preview min-h-36">
                <div><span className={`block h-4 w-28 ${block}`} /><span className={`mt-3 block h-6 w-36 max-w-full ${block}`} /><span className={`mt-2 block h-3 w-28 ${block}`} /></div>
                <span className="mx-auto h-32 w-20 rounded-2xl bg-surface/65" />
              </div>
            </div>
            <div className="style-profile-content">
            <div className="style-profile-basics">
              <span className={`block h-5 w-20 ${block}`} />
              {[0, 1].map(index => <div className="style-profile-field" key={index}><span className={`mb-2 block h-3 w-12 ${block}`} /><span className="block h-13 rounded-xl bg-line/40" /></div>)}
              <div className="style-profile-basic-measurements">{[0, 1].map(index => <div className="style-profile-field" key={index}><span className={`mb-2 block h-3 w-12 ${block}`} /><span className="block h-11 rounded-xl bg-line/40" /></div>)}</div>
            </div>
            <div className="style-profile-measurements flex h-15 items-center"><span className={`block h-4 w-32 ${block}`} /></div>
            <div className="style-profile-fit"><span className={`mb-4 block h-4 w-24 ${block}`} /><div className="style-profile-fit-grid">{[0, 1, 2].map(index => <span className="h-20 rounded-xl border border-line bg-surface" key={index} />)}</div></div>
            </div>
          </div>
        </div>
        <div className="shrink-0 border-t border-line bg-surface px-5 pt-3 pb-[calc(.75rem+env(safe-area-inset-bottom))]"><div className="mx-auto max-w-2xl"><span className={`mx-auto mb-2 block h-3 w-52 max-w-full ${block}`} /><span className="block h-12 rounded-xl bg-line/60" /></div></div>
      </div>
    </section>
  )
}
