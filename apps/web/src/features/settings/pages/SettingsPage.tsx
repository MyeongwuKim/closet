/**
 * 설정 목록과 AI 룩북 프로필 상세 경로를 구성한다. 프로필 조회 결과는 편집 폼의 초기값으로 전달한다.
 */
import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageTitle } from '../../../components/PageTitle'
import { CollectionHeading } from '../../../components/CollectionHeading'
import { StyleProfileRouteSkeleton } from '../../../components/layout/TabRouteSkeleton'
import { useMeQuery } from '../api/profileQueries'
import { SettingsDrawerList } from '../components/SettingsDrawerList'
import { StyleProfileForm } from '../components/StyleProfileForm'
import { type StyleProfile, useStyleProfileStore } from '../stores/useStyleProfileStore'

export function StyleProfilePage() {
  const localProfile = useStyleProfileStore((state) => state.profile)
  const meQuery = useMeQuery()

  // 첫 조회가 끝난 뒤 폼을 만들고, 같은 사용자의 재조회에는 입력 중인 값을 유지한다.
  if (meQuery.isPending) {
    return <StyleProfileRouteSkeleton />
  }

  const initialProfile: StyleProfile = meQuery.data
    ? {
        gender: meQuery.data.styleProfile.gender,
        bodyBuild: meQuery.data.styleProfile.bodyBuild,
        heightCm: meQuery.data.styleProfile.heightCm?.toString() ?? '',
        weightKg: meQuery.data.styleProfile.weightKg?.toString() ?? '',
        chestCircumferenceCm:
          meQuery.data.styleProfile.chestCircumferenceCm?.toString() ?? '',
        waistCircumferenceCm:
          meQuery.data.styleProfile.waistCircumferenceCm?.toString() ?? '',
        hipCircumferenceCm:
          meQuery.data.styleProfile.hipCircumferenceCm?.toString() ?? '',
        thighCircumferenceCm:
          meQuery.data.styleProfile.thighCircumferenceCm?.toString() ?? '',
        shoulderWidthCm:
          meQuery.data.styleProfile.shoulderWidthCm?.toString() ?? '',
        inseamCm: meQuery.data.styleProfile.inseamCm?.toString() ?? '',
        preferredFit: meQuery.data.styleProfile.preferredFit,
        preferredStyles: meQuery.data.styleProfile.preferredStyles,
      }
    : localProfile

  return (
    <section
      className="classification-page-enter fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label="AI 룩북 프로필"
    >
      <header className="shrink-0 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-2xl items-center gap-2 px-3 py-2 sm:min-h-18 sm:px-5">
          <Link
            to="/settings"
            className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-surface"
            aria-label="AI 룩북 프로필 닫기"
            autoFocus
          >
            <ChevronLeft size={24} strokeWidth={2.2} />
          </Link>
          <PageTitle
            title="AI 룩북 프로필"
            description="내 체형과 착용감을 룩북에 참고해요."
            compact
          />
        </div>
      </header>

      <StyleProfileForm
        key={meQuery.data?.id ?? 'local'}
        initialProfile={initialProfile}
      />
    </section>
  )
}

export function SettingsPage() {
  return (
    <section className="settings-page">
      <CollectionHeading title="설정" />

      <SettingsDrawerList />

    </section>
  )
}
