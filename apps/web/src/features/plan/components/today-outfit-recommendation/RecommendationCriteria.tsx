import type { TodayOutfitRecommendation, WardrobeItem } from '@closet/types'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'

interface RecommendationCriteriaProps {
  criteria: NonNullable<TodayOutfitRecommendation['selectionCriteria']>
  items: WardrobeItem[]
}

/** 서버에서 구분한 조합 전체의 판단 조건과 옷별 근거를 추천 순서에 맞춰 표시한다. */
export function RecommendationCriteria({ criteria, items }: RecommendationCriteriaProps) {
  const general = criteria.filter(criterion => !criterion.itemIds.length)
  const selections = items.map(item => ({
    item,
    evidence: criteria.filter(criterion => criterion.itemIds.includes(item.id)),
  })).filter(selection => selection.evidence.length > 0)

  return (
    <div className="space-y-5 break-keep wrap-anywhere">
      {general.length > 0 && (
        <section>
          <h3 className="text-base font-bold">코디 선정 기준</h3>
          <dl className="mt-2 divide-y divide-line/60 rounded-2xl bg-canvas px-4 py-1">
            {general.map(({ label, value }) => (
              <div key={label + value} className="grid grid-cols-[4.5rem_1fr] gap-2 py-2.5 text-sm leading-5">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {selections.length > 0 && (
        <section>
          <h3 className="text-base font-bold">아이템별 선택 이유</h3>
          <ul className="mt-1 divide-y divide-line/60">
            {selections.map(({ item, evidence }) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-canvas">
                  <ClosetItemVisual item={item} compact />
                </div>
                <div className="min-w-0 text-sm leading-5">
                  <strong className="font-semibold">{item.name}</strong>
                  {evidence.map(({ label, value }) => (
                    <p key={label + value} className="mt-1 text-muted">
                      <span className="font-medium text-accent">{label}</span> · {value}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
