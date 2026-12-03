
interface CatalogCardSkeletonGridProps {
  variant: 'wardrobe' | 'outfit'
  count?: number
  featured?: boolean
}

/** 목록 조회 중 사진과 제목 자리를 표시한다. 옷장 사진과 코디북 표지의 실제 배치에 맞춘다. */
export function CatalogCardSkeletonGrid({
  variant,
  count = 8,
  featured = false,
}: CatalogCardSkeletonGridProps) {
  const loadingLabel =
    variant === 'wardrobe' ? '옷장을 불러오는 중' : '코디북을 불러오는 중'

  return (
    <div
      className={`${variant === 'outfit' ? 'lookbook-cover-grid' : 'wardrobe-item-grid gap-x-4 sm:gap-x-6'} grid motion-safe:animate-pulse grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`}
      role="status"
      aria-label={loadingLabel}
    >
      <span className="sr-only">{loadingLabel}</span>
      {Array.from({ length: count }, (_, index) => (
        <div
          className={variant === 'outfit' ? 'lookbook-cover-card' : 'collection-clipped-card closet-gallery-card'}
          data-featured={variant === 'outfit' && featured && index === 0 ? 'true' : undefined}
          aria-hidden="true"
          key={index}
        >
          {variant === 'outfit' && <div className="lookbook-cover-masthead"><span className="h-3 w-1/3 bg-line/35" /></div>}
          <div className={variant === 'outfit' ? 'lookbook-cover-visual' : 'collection-photo'}>
            <div className="aspect-[4/5] rounded-xs bg-line/35" />
          </div>
          {variant === 'outfit' ? (
            <div className="lookbook-cover-label">
              <div className="h-5">
                <span className="block h-3.5 w-2/3 rounded-full bg-line/55" />
              </div>
              <span className="mt-2 block h-3 w-4/5 rounded-full bg-line/35" />
              <span className="mt-2 block h-3 w-1/2 rounded-full bg-line/30" />
            </div>
          ) : (
            <div className="catalog-card-caption">
              <div className="flex h-5 items-center">
                <span className="h-3.5 w-2/3 rounded-full bg-line/55" />
              </div>
              <div className="mt-1.5 flex h-4 items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full bg-line/55" />
                <span className="h-3 w-3/4 rounded-full bg-line/35" />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
