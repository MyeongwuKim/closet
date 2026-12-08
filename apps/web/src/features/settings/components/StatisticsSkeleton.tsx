import './StatisticsSkeleton.css'
import './StatisticsReport.css'

/** 통계 초기 조회 동안 요약 행·탭·분포 영역이 실제 화면과 같은 위치에 놓인다. */
export function StatisticsSkeleton() {
  return (
    <div className="min-h-0 flex-1 overflow-hidden" role="status">
      <span className="sr-only">옷장 통계를 불러오는 중</span>
      <div aria-hidden="true">
        <div className="pt-4">
          <div className="mx-auto max-w-3xl px-5 sm:px-6">
            <div className="statistics-summary">
              {[0, 1, 2].map(index => <div key={index}>
                <div className="h-4 w-3/4 rounded-full bg-line/60" />
                <div className="mt-1 flex h-[30px] items-center"><div className="h-5 w-9 rounded-md bg-line" /></div>
              </div>)}
            </div>
            <div className="ml-auto mt-2 h-4 w-36 rounded-full bg-line/60" />
            <div className="statistics-report-tabs">
              <div className="flex h-11 items-center justify-center"><span className="h-3 w-16 rounded-full bg-line" /></div>
              <div className="flex h-11 items-center justify-center"><span className="h-3 w-16 rounded-full bg-line/60" /></div>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-3xl px-5 py-5 sm:px-6">
          <div className="statistics-overview">
            <div className="statistics-report-section">
              <div className="h-5 w-32 rounded-full bg-line" />
              <div className="mt-4 h-8 w-36 rounded-md bg-line" />
              <div className="mt-4 h-5 w-full rounded-md bg-line" />
              <div className="statistics-loading-bars mt-4 grid grid-cols-2 gap-3">
                {[0, 1, 2, 3, 4].map(index => <div key={index} className="h-3 rounded-full bg-line" />)}
              </div>
            </div>
            <div className="statistics-report-section">
              <div className="h-5 w-36 rounded-full bg-line" />
              <div className="mt-3 h-3 w-48 max-w-full rounded-full bg-line/60" />
              <div className="mt-4 h-[55px] rounded-lg bg-line" />
              <div className="statistics-loading-bars mt-4 grid gap-3">
                {[0, 1, 2, 3, 4].map(index => <div key={index} className="h-3 rounded-full bg-line" />)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
