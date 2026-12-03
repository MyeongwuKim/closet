import { useRef } from 'react'
import type { IconHandle } from '@animateicons/react'
import { SearchIcon } from '@animateicons/react/lucide/search-icon'

interface CollectionSearchButtonProps {
  label: string
  isOpen: boolean
  onToggle: () => void
}

/** 목록 제목 옆에서 검색 입력창을 열고 닫으며 현재 펼침 상태를 전달한다. */
export function CollectionSearchButton({ label, isOpen, onToggle }: CollectionSearchButtonProps) {
  const iconRef = useRef<IconHandle>(null)
  return (
    <button
      type="button"
      onMouseEnter={() => iconRef.current?.startAnimation()} onMouseLeave={() => iconRef.current?.stopAnimation()}
      onClick={() => { iconRef.current?.startAnimation(); onToggle() }}
      className="collection-action"
      aria-label={isOpen ? `${label} 닫기` : label}
      aria-expanded={isOpen}
      title={isOpen ? '검색 닫기' : label}
    >
      <SearchIcon ref={iconRef} size={20} duration={0.7} aria-hidden="true" />
    </button>
  )
}
