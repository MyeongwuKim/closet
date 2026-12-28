import { useLayoutEffect, useRef, useState } from 'react'
import type { OutfitPreview, Season } from '@closet/types'
import { getAccessToken } from '../../../lib/auth'
import { useUiStore } from '../../../stores/useUiStore'
import { useOutfitsQuery } from '../../lookbook/api/lookbookQueries'
import type { OutfitWardrobeItem } from '../../lookbook/types'
import { findDuplicateOutfit } from '../../lookbook/utils/outfitComposition'

export type ApplyRecommendedOutfit = (
  items: OutfitWardrobeItem[],
  preview?: OutfitPreview,
) => Promise<false | { previewImageAssetId?: string; successMessage: string }>

export interface RecommendationLookbookDraft {
  name: string
  style?: string | null
  season: Season
  items: OutfitWardrobeItem[]
  preview?: OutfitPreview
  token: string | null
  source: 'direct' | 'planner'
}

type RecommendedLook = Omit<RecommendationLookbookDraft, 'token' | 'source'>

/** 직접 저장은 일정 변경 없이 입력창을 연다. 날짜 저장 후에는 코디북에 없는 조합만 추가를 제안한다. */
export function useRecommendationPlannerOffer(onApply: ApplyRecommendedOutfit, onFinish: () => void, refreshing = false) {
  const outfits = useOutfitsQuery(false)
  const pushToast = useUiStore((state) => state.pushToast)
  const applyingRef = useRef(false)
  const [isApplying, setIsApplying] = useState(false)
  const [draft, setDraft] = useState<RecommendationLookbookDraft | null>(null)

  const trigger = useRef<HTMLButtonElement | null>(null)

  // 코디 저장 직후 옷장을 다시 읽는 동안에는 추천 버튼이 비활성화된다. 다른 곳으로 옮긴 초점은 뺏지 않는다.
  useLayoutEffect(() => {
    if (draft || refreshing || !trigger.current) return
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) trigger.current?.focus({ preventScroll: true })
      trigger.current = null
    })
    return () => cancelAnimationFrame(frame)
  }, [draft, refreshing])

  function openLookbook(look: RecommendedLook, button: HTMLButtonElement) {
    if (applyingRef.current || draft) return
    trigger.current = button
    setDraft({ ...look, token: getAccessToken(), source: 'direct' })
  }

  async function apply({ name, style, season, items, preview }: RecommendedLook) {
    if (applyingRef.current || draft) return false
    const token = getAccessToken()
    applyingRef.current = true
    setIsApplying(true)
    try {
      const result = await onApply(items, preview)
      if (!result || token !== getAccessToken()) return false
      const lookbook = await outfits.refetch()
      if (token !== getAccessToken()) return false

      if (lookbook.isSuccess && !findDuplicateOutfit(lookbook.data, items.map((item) => item.id))) {
        const storedPreview = preview && result.previewImageAssetId
          ? { ...preview, assetId: result.previewImageAssetId }
          : preview
        setDraft({ name, style, season, items, preview: storedPreview, token, source: 'planner' })
      } else {
        pushToast(result.successMessage, 'success')
        onFinish()
      }
      return true
    } finally {
      applyingRef.current = false
      setIsApplying(false)
    }
  }

  function finish() {
    setDraft(null)
    if (draft?.source === 'planner') onFinish()
  }

  return { apply, openLookbook, draft, isApplying, finish }
}
