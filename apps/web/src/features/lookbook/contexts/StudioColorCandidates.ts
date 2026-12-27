import { createContext } from 'react'
import type { WardrobeItem } from '@closet/types'

/** 추천 색을 누른 뒤 보게 될 수량을 계산하도록, 현재 옷장에서 색상 외 조건을 통과한 옷만 전달한다. */
export const StudioColorCandidates = createContext<WardrobeItem[]>([])
