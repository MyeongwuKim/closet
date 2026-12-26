import { AtSign, ChevronRight, LogOut, Mail, UserRound, UserRoundX } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLogoutMutation } from '../../auth/api/authQueries'
import { useAccountInfoQuery, useDeleteAccountMutation } from '../api/accountQueries'
import { SettingsDetailLayout } from '../components/SettingsDetailLayout'
import { AccountDeletionDialog } from '../components/AccountDeletionDialog'
import { ViewerSessionChangedError } from '../api/profileQueries'
import { useUiStore } from '../../../stores/useUiStore'
import { isLoggedIn } from '../../../lib/auth'
import './SettingsIdentity.css'

/** 설정 → 계정 관리에서 로그인 정보를 확인한다. 로그아웃과 최종 확인을 거친 서버 회원탈퇴를 제공하며 실패 시 현재 계정을 유지한다. */
export function AccountSettingsPage() {
  const me = useAccountInfoQuery()
  const logout = useLogoutMutation()
  const navigate = useNavigate()
  const deletion = useDeleteAccountMutation()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const closeDeletion = useCallback(() => setDeleteOpen(false), [])
  const pushToast = useUiStore(state => state.pushToast)

  /** 로그아웃 응답을 기다리는 동안 다른 탭에서 로그인한 계정은 유지한다. */
  const signOut = async () => {
    await logout.mutateAsync().catch(() => undefined)
    if (!isLoggedIn()) navigate('/login', { replace: true })
  }

  /** 확인창에서만 서버 탈퇴를 실행한다. 성공은 로그인으로 이동하고 오류는 같은 화면에서 재시도할 수 있게 알린다. */
  const deleteAccount = async () => {
    if (deletion.isPending) return
    try {
      await deletion.mutateAsync()
      pushToast('회원탈퇴가 완료됐어요.', 'success')
      navigate('/login', { replace: true })
    } catch (error) {
      if (!(error instanceof ViewerSessionChangedError)) pushToast(error instanceof Error ? error.message : '회원탈퇴를 완료하지 못했어요. 다시 시도해주세요.', 'error')
    }
  }

  return (
    <SettingsDetailLayout title="계정 관리" description="로그인 정보와 계정을 관리해요." className="settings-detail-identity" entryTo="/settings/account">
      <section aria-labelledby="account-info-heading">
        <h2 id="account-info-heading" className="settings-detail-section-heading">로그인 정보</h2>
        {me.isPending ? <p role="status" className="settings-account-loading">계정 정보를 불러오는 중…</p> : me.isError ? (
          <div className="settings-detail-retry">
            <span role="alert">계정 정보를 불러오지 못했어요.</span>
            <button type="button" onClick={() => void me.refetch()} disabled={me.isFetching}>다시 시도</button>
          </div>
        ) : (
          <dl className="settings-detail-group settings-account-info">
            <div className="settings-identity-hero">
              <dt><span className="settings-identity-avatar" aria-hidden="true"><UserRound size={29} strokeWidth={1.6} /></span>이름</dt>
              <dd>{me.data.displayName || '등록된 이름 없음'}</dd>
            </div>
            {me.data.loginId && <div className="settings-identity-data-row"><dt><AtSign size={18} strokeWidth={1.7} aria-hidden="true" />로그인 ID</dt><dd>{me.data.loginId}</dd></div>}
            {me.data.email && <div className="settings-identity-data-row"><dt><Mail size={18} strokeWidth={1.7} aria-hidden="true" />이메일</dt><dd>{me.data.email}</dd></div>}
          </dl>
        )}
      </section>
      <section aria-labelledby="account-session-heading">
        <h2 id="account-session-heading" className="settings-detail-section-heading">계정 이용</h2>
        <div className="settings-detail-group">
          <button type="button" disabled={logout.isPending || deletion.isPending} className="settings-identity-action"
            onClick={() => void signOut()}>
            <span className="settings-identity-icon" aria-hidden="true"><LogOut size={21} strokeWidth={1.7} /></span>
            <span className="settings-identity-copy">
              <span className="settings-detail-row-title">{logout.isPending ? '로그아웃 중…' : '로그아웃'}</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.7} className="settings-identity-chevron" aria-hidden="true" />
          </button>
        </div>
      </section>
      <section aria-labelledby="account-delete-heading">
        <h2 id="account-delete-heading" className="settings-detail-section-heading">계정 삭제</h2>
        <div className="settings-detail-group">
          <button type="button" className="settings-identity-action settings-account-delete"
            aria-label="회원탈퇴" aria-describedby="account-delete-note"
            disabled={me.isPending || me.isError || logout.isPending || deletion.isPending}
            onClick={() => setDeleteOpen(true)}>
            <span className="settings-identity-icon" aria-hidden="true"><UserRoundX size={21} strokeWidth={1.7} /></span>
            <span className="settings-identity-copy">
              <span className="settings-detail-row-title">회원탈퇴</span>
              <span id="account-delete-note" className="settings-detail-description">옷장, 코디와 착용 기록이 모두 삭제돼요.</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.7} className="settings-identity-chevron" aria-hidden="true" />
          </button>
        </div>
      </section>
      {deleteOpen && <AccountDeletionDialog pending={deletion.isPending} onCancel={closeDeletion} onConfirm={() => void deleteAccount()} />}
    </SettingsDetailLayout>
  )
}
