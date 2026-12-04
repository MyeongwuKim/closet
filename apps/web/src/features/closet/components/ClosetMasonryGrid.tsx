import type { ReactNode } from 'react'
import { CatalogMasonryGrid } from '../../../components/CatalogMasonryGrid'

interface ClosetMasonryGridProps {
  children: ReactNode
  resultKey: string
  seasonKey: string
  isPending: boolean
  /** 종류 전환이 목록 전체의 모션을 담당 중이면 카드 모션은 생략한다. */
  animate?: boolean
}

/** 공용 Masonry 배치에 옷장의 열 개수와 옷 ID 속성을 연결한다. */
export function ClosetMasonryGrid(props: ClosetMasonryGridProps) {
  return (
    <CatalogMasonryGrid
      {...props}
      className="wardrobe-item-grid closet-masonry-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      columnProperty="--closet-masonry-columns"
      itemIdAttribute="data-wardrobe-id"
    />
  )
}
