import type { AiCreditHistoryEntry } from '@closet/types'
import { Camera, Coins, RefreshCw, RotateCcw, Shirt, type LucideIcon } from 'lucide-react'
import { memo, useState } from 'react'
import { getKoreaPlannerToday } from '../../plan/utils/plannerWear'
import { useAiCreditHistoryQuery } from '../api/previewCreditQueries'

const labels: Record<AiCreditHistoryEntry['kind'], [string, LucideIcon]> = {
  REFILL: ['자동 충전', RefreshCw],
  REWARD: ['광고 시청 보상', Coins],
  RECOMMENDATION: ['코디 추천', Shirt],
  PREVIEW: ['AI 룩북 생성', Camera],
  REFUND: ['사용권 반환', RotateCcw],
  TEST_REFILL: ['테스트 충전', Coins],
}
const clock = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Seoul' })
const filters = ['전체', '사용', '충전'] as const

/** 서버가 기록한 거래 직후 잔액을 한국 날짜로 묶는다. 실패 반환은 충전과 구분해 전체 목록에서만 보여준다. */
export const AiCreditHistory = memo(function AiCreditHistory({ balance, serverNow }: { balance: number; serverNow?: string | null }) {
  const [filter, setFilter] = useState<typeof filters[number]>('전체')
  const history = useAiCreditHistoryQuery(balance)
  const today = getKoreaPlannerToday(serverNow ? new Date(serverNow) : new Date())
  const days = new Map<string, AiCreditHistoryEntry[]>()
  for (const entry of history.data ?? []) {
    if (filter === '사용' && entry.delta >= 0) continue
    if (filter === '충전' && (entry.delta <= 0 || entry.kind === 'REFUND')) continue
    const date = getKoreaPlannerToday(new Date(entry.createdAt))
    const group = days.get(date)
    if (group) group.push(entry)
    else days.set(date, [entry])
  }

  return (
    <section aria-label="사용권 내역" className="mt-4">
      <div className="flex items-center justify-between border-b border-line">
        <div className="flex">
          {filters.map(label => (
            <button key={label} type="button" aria-pressed={filter === label} onClick={() => setFilter(label)}
              className="min-h-11 min-w-11 border-b-2 border-transparent px-2 text-sm text-muted aria-pressed:border-ink aria-pressed:font-bold aria-pressed:text-ink">
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">최근 50건</span>
      </div>
      {history.isPending ? (
        <p className="py-4 text-center text-sm text-muted" role="status">내역을 불러오고 있어요.</p>
      ) : history.isError ? (
        <div role="alert" className="mt-2 flex flex-wrap items-center justify-center text-sm">
          내역을 불러오지 못했어요.
          <button type="button" className="min-h-11 px-2 font-bold text-accent" onClick={() => void history.refetch()}>다시 시도</button>
        </div>
      ) : days.size === 0 ? (
        <p className="py-4 text-center text-sm text-muted" role="status">{filter === '전체' ? '아직 사용권 내역이 없어요.' : `최근 ${filter} 내역이 없어요.`}</p>
      ) : (
        <div className="max-h-[36dvh] overflow-y-auto overscroll-contain" key={filter}>
          {[...days].map(([date, entries]) => (
            <div key={date}>
              <h3 className="pt-3 text-xs font-semibold text-muted">{date === today ? '오늘' : date.replaceAll('-', '. ')}</h3>
              <ul className="divide-y divide-line">
                {entries.map(entry => {
                  const [label, Icon] = labels[entry.kind] ?? ['사용권 변동', Coins]
                  return (
                    <li key={entry.id} className="flex items-center gap-3 py-3 text-sm tabular-nums">
                      <Icon size={19} className="shrink-0 text-accent" aria-hidden="true" />
                      <div className="flex-1">
                        <b>{label}</b>
                        <time dateTime={entry.createdAt} className="mt-0.5 block text-xs text-muted">{clock.format(new Date(entry.createdAt))}</time>
                      </div>
                      <div className="text-right">
                        <b className={entry.delta > 0 ? 'text-success' : 'text-danger'}>{entry.delta > 0 ? '+' : ''}{entry.delta}개</b>
                        <span className="mt-0.5 block text-xs text-muted">잔액 {entry.balance}개</span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
})
