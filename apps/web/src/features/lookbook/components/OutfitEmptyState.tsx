import type { ReactNode } from 'react'
import { OutfitEmptyHanger } from '../../../components/OutfitEmptyHanger'
import './OutfitEmptyState.css'

interface OutfitEmptyStateProps {
  title: string
  description?: string
  actions?: ReactNode
}

/** 옷이 없는 착장 상세에 빈 옷걸이와 상태 안내를 보여주며, 호출 화면에서 가능한 다음 행동을 함께 배치한다. */
export function OutfitEmptyState({ title, description, actions }: OutfitEmptyStateProps) {
  return (
    <section className="outfit-empty-state" aria-label={title}>
      <div className="outfit-empty-stage" aria-hidden="true">
        <span className="outfit-empty-rail" />
        <OutfitEmptyHanger className="outfit-empty-hanger" />
      </div>
      <div className="outfit-empty-copy">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
        {actions && <div className="outfit-empty-actions" role="group" aria-label="코디 선택 방법">{actions}</div>}
      </div>
    </section>
  )
}
