/** 아직 착장이 걸리지 않은 옷걸이를 나타내는 공통 장식 아이콘이다. */
export function OutfitEmptyHanger({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 96 80"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M41 22a7 7 0 1 1 12.4 4.5C50.2 30 48 31 48 36v5"
        stroke="var(--color-accent)"
        strokeWidth="2.5"
      />
      <path
        d="M48 40c-4 0-8 3-13 6.2L15.6 58.8c-2.5 1.6-3.5 4.4-2.1 6.7 1.1 2 3.4 3 6 3h57c2.6 0 4.9-1 6-3 1.4-2.3.4-5.1-2.1-6.7L61 46.2C56 43 52 40 48 40Z"
        fill="var(--color-sage)"
        stroke="var(--color-accent)"
        strokeWidth="2.5"
      />
      <path d="M48 48 27 61h42L48 48Z" fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth="1.5" />
    </svg>
  )
}
