import { useState } from 'react'
import { LogIn } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { isLoggedIn } from '../../../lib/auth'
import { useTestLoginMutation } from '../api/authQueries'
import { LoginWelcome } from '../components/LoginWelcome'

/** 로그인 → 플래너 진입. 테스트 계정 입력을 인증 API에 보내고, 성공하면 이전에 요청한 화면 또는 플래너로 이동한다. */
export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const testLogin = useTestLoginMutation()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const from = location.state?.from
  const destination = typeof from === 'string' && /^\/(?![/\\])/.test(from) && !/^\/login(?:[?#/]|$)/.test(from)
    ? from
    : '/plan'

  if (isLoggedIn()) return <Navigate to={destination} replace />

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')

    try {
      await testLogin.mutateAsync({
        loginId,
        password,
        displayName: displayName || undefined,
      })
      navigate(destination, { replace: true })
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : '로그인하지 못했어요.',
      )
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10 text-ink">
      <section className="room-login-cabinet w-full max-w-md overflow-hidden bg-surface shadow-[0_12px_48px_rgba(67,57,47,0.06)]">
        <LoginWelcome />
        <div className="mx-6 rounded-2xl bg-sage p-4 sm:mx-8">
          <h2 className="text-sm font-semibold">테스트 계정으로 시작하기</h2>
          <p className="mt-2 text-xs leading-5 break-keep text-muted">
            신규 가입이 열려 있으면 처음 쓰는 ID로 계정이 만들어져요.
            새 비밀번호는 12자 이상 입력해주세요.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 p-6 sm:p-8">
          <label className="grid gap-2 text-sm font-medium">
            테스트 ID
            <input
              value={loginId}
              onChange={(event) => setLoginId(event.target.value)}
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9._\-]+"
              autoCapitalize="none"
              autoComplete="username"
              placeholder="예: closet_test"
              className="h-12 rounded-xl border border-line bg-canvas px-3 outline-none focus:border-ink"
              required
            />
          </label>

          <label className="grid gap-2 text-sm font-medium">
            비밀번호
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={4}
              maxLength={72}
              autoComplete="current-password"
              placeholder="기존 비밀번호 또는 새 비밀번호"
              className="h-12 rounded-xl border border-line bg-canvas px-3 outline-none focus:border-ink"
              required
            />
          </label>

          <label className="grid gap-2 text-sm font-medium">
            <span>표시 이름 <span className="font-normal text-muted">선택</span></span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={30}
              placeholder="입력하지 않으면 ID로 표시"
              className="h-12 rounded-xl border border-line bg-canvas px-3 outline-none focus:border-ink"
            />
          </label>

          {errorMessage && (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium break-keep text-danger">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={testLogin.isPending}
            className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            <LogIn size={18} />
            {testLogin.isPending ? '로그인 중…' : '테스트 로그인'}
          </button>
        </form>
      </section>
    </main>
  )
}
