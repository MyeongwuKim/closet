import type { ClothingCategory } from './index.js'

export interface WardrobeItemKindInput {
  name: string
  category: ClothingCategory | null
  subcategory?: string | null
}

export const MAX_OUTFIT_ITEMS: 8
export function hasMinimumOutfitItems(items: readonly Pick<WardrobeItemKindInput, 'category'>[]): boolean
export function isBagItem(item: WardrobeItemKindInput): boolean
export type AccessoryRole = 'bag' | 'head' | 'eyewear' | 'neck' | 'other'
export function getAccessoryRole(item: WardrobeItemKindInput): AccessoryRole | undefined
export function isLookbookPhotoAccessory(item: WardrobeItemKindInput): boolean
