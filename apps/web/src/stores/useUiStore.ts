import { create } from 'zustand'
import type {
  ClothingCategory,
  ClothingClassificationSuggestion,
  ColorMode,
  FashionItemAttributes,
} from '@closet/types'
import { deferSharedPhoto, type SharedWardrobePhotoReference } from '../features/closet/utils/sharedWardrobePhotoReceipt'
import type { RecentWearReminderRequest } from '../features/plan/utils/recentWearReminder'

export interface ClassificationCandidate {
  /** 여러 사진을 함께 고른 등록 묶음인지 표시한다. 마지막 한 벌만 남아도 목록 확인 화면을 유지한다. */
  isBatch?: boolean
  itemId: string
  /** 다른 앱에서 공유된 경우 저장 완료 전까지 기기에 남아 있는 원본의 식별 정보다. */
  sharedPhoto?: SharedWardrobePhotoReference
  imageUrl: string
  originalImageUrl?: string
  /** 분석에 사용한 잘린 사진. 누끼를 취소할 때도 이 영역으로 돌아간다. */
  preparedImageUrl?: string
  originalFilename?: string
  itemName: string
  category: ClothingCategory | null
  subcategory: string
  colorName: string
  colorDetailName: string
  colorHex: string
  colorRgb: [number, number, number]
  colorMode: ColorMode | null
  fashionAttributes: FashionItemAttributes | null
  confidence: number | null
  model: string | null
  candidates: ClothingClassificationSuggestion[]
  analysisFailed: boolean
}

/** 등록 후보의 원본·편집본·표시용 임시 URL을 중복 없이 해제한다. */
export function revokeClassificationImages(candidate: ClassificationCandidate, keep?: string) {
  for (const url of new Set([candidate.imageUrl, candidate.originalImageUrl, candidate.preparedImageUrl])) {
    if (url?.startsWith('blob:') && url !== keep) URL.revokeObjectURL(url)
  }
}

interface Toast {
  id: string
  message: string
  variant: 'info' | 'success' | 'error'
  isLeaving: boolean
}

const TOAST_EXIT_DURATION_MS = 260

interface UiState {
  classificationQueue: ClassificationCandidate[]
  toasts: Toast[]
  recentWearConfirmation: RecentWearReminderRequest | null
  recentWearConfirmationOwnerId: string | null
  recentWearConfirmationResolver: ((confirmed: boolean) => void) | null
  enqueueClassification: (candidate: ClassificationCandidate) => void
  setClassificationDisplayImage: (itemId: string, imageUrl: string) => boolean
  /** 저장을 마친 사진만 대기열에서 제거한다. 이미 닫힌 사진의 늦은 응답은 다른 후보에 영향을 주지 않는다. */
  completeClassification: (itemId: string) => void
  /** 지정한 등록 후보의 임시 이미지를 해제하고 대기열에서 제거한다. */
  cancelClassification: (itemId: string) => void
  /** 분석 세션을 끝낼 때 남은 임시 이미지를 해제하고 확인 대기열을 비운다. */
  disposeClassificationImages: () => void
  pushToast: (message: string, variant?: Toast['variant']) => void
  dismissToast: (id: string) => void
  requestRecentWearConfirmation: (
    reminder: RecentWearReminderRequest,
    ownerId: string,
  ) => Promise<boolean>
  cancelRecentWearConfirmation: (ownerId: string) => void
  resolveRecentWearConfirmation: (confirmed: boolean) => void
}

export const useUiStore = create<UiState>((set, get) => ({
  classificationQueue: [],
  toasts: [],
  recentWearConfirmation: null,
  recentWearConfirmationOwnerId: null,
  recentWearConfirmationResolver: null,
  enqueueClassification: (candidate) =>
    set((state) => ({
      classificationQueue: [...state.classificationQueue, candidate],
    })),
  /** 같은 후보의 표시 이미지만 바꾸고 이제 쓰지 않는 누끼 임시 URL은 해제한다. */
  setClassificationDisplayImage: (itemId, imageUrl) => {
    const candidate = get().classificationQueue.find((entry) => entry.itemId === itemId)
    if (!candidate) return false
    if (candidate.imageUrl === imageUrl) return true
    if (candidate.imageUrl !== candidate.originalImageUrl && candidate.imageUrl !== candidate.preparedImageUrl && candidate.imageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(candidate.imageUrl)
    }
    set((state) => ({
      classificationQueue: state.classificationQueue.map((entry) => entry === candidate ? { ...entry, imageUrl } : entry),
    }))
    return true
  },
  completeClassification: (itemId) =>
    set((state) => ({
      classificationQueue: state.classificationQueue.filter((candidate) => candidate.itemId !== itemId),
    })),
  cancelClassification: (itemId) => {
    const candidate = get().classificationQueue.find((entry) => entry.itemId === itemId)
    if (candidate) {
      revokeClassificationImages(candidate)
      if (candidate.sharedPhoto) {
        deferSharedPhoto(candidate.sharedPhoto)
        get().pushToast('공유한 사진은 기기에 남겨뒀어요. 옷장을 다시 열면 불러올 수 있어요.', 'info')
      }
    }

    set((state) => ({
      classificationQueue: state.classificationQueue.filter((entry) => entry.itemId !== itemId),
    }))
  },
  disposeClassificationImages: () => {
    get().classificationQueue.forEach((candidate) => {
      revokeClassificationImages(candidate)
      if (candidate.sharedPhoto) deferSharedPhoto(candidate.sharedPhoto)
    })
    set({ classificationQueue: [] })
  },
  pushToast: (message, variant = 'info') => {
    const id = crypto.randomUUID()
    set((state) => ({
      toasts: [...state.toasts, { id, message, variant, isLeaving: false }],
    }))

    window.setTimeout(() => get().dismissToast(id), 3500)
  },
  dismissToast: (id) => {
    const toast = get().toasts.find((item) => item.id === id)
    if (!toast || toast.isLeaving) return

    set((state) => ({
      toasts: state.toasts.map((item) =>
        item.id === id ? { ...item, isLeaving: true } : item,
      ),
    }))

    window.setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((item) => item.id !== id),
      }))
    }, TOAST_EXIT_DURATION_MS)
  },
  requestRecentWearConfirmation: (reminder, ownerId) => {
    if (get().recentWearConfirmationResolver) {
      return Promise.resolve(false)
    }

    return new Promise<boolean>((resolve) => {
      set({
        recentWearConfirmation: reminder,
        recentWearConfirmationOwnerId: ownerId,
        recentWearConfirmationResolver: resolve,
      })
    })
  },
  cancelRecentWearConfirmation: (ownerId) => {
    const state = get()
    if (state.recentWearConfirmationOwnerId !== ownerId) return

    set({
      recentWearConfirmation: null,
      recentWearConfirmationOwnerId: null,
      recentWearConfirmationResolver: null,
    })
    state.recentWearConfirmationResolver?.(false)
  },
  resolveRecentWearConfirmation: (confirmed) => {
    const resolve = get().recentWearConfirmationResolver
    if (!resolve) return

    set({
      recentWearConfirmation: null,
      recentWearConfirmationOwnerId: null,
      recentWearConfirmationResolver: null,
    })
    resolve(confirmed)
  },
}))
