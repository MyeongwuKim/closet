import { useEffect, useRef, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { getCatalogThumbnailUrl } from '../lib/catalogImageUrl'
import './CatalogImage.css'

type Priority = 'high' | 'auto'
const callbacks = new Map<Element, (priority: Priority) => void>()
let observer: IntersectionObserver | undefined

/** 목록 전체가 하나의 관찰자를 공유한다. 보이는 사진은 우선 요청하고 아래쪽 사진은 160px 이내에서만 요청한다. */
function observeImage(element: Element, request: (priority: Priority) => void) {
  if (typeof IntersectionObserver === 'undefined') {
    request('auto')
    return () => {}
  }
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const callback = callbacks.get(entry.target)
      if (!callback) continue
      const rect = entry.intersectionRect
      const visible = rect.bottom > 0 && rect.top < window.innerHeight
        && rect.right > 0 && rect.left < window.innerWidth
      callback(visible ? 'high' : 'auto')
      callbacks.delete(entry.target)
      observer?.unobserve(entry.target)
    }
  }, { rootMargin: '160px 0px' })
  callbacks.set(element, request)
  observer.observe(element)
  return () => {
    callbacks.delete(element)
    observer?.unobserve(element)
  }
}

interface CatalogImageProps {
  src: string
  alt: string
  className?: string
}

/** 목록 전용 이미지. 실제 요청 전에도 카드 크기를 유지하며 썸네일 실패 시 기존 사진을 한 번 요청한다. */
export function CatalogImage(props: CatalogImageProps) {
  return <CatalogImageRequest key={props.src} {...props} />
}

function CatalogImageRequest({ src, alt, className }: CatalogImageProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const [priority, setPriority] = useState<Priority>()
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [fallback, setFallback] = useState(false)
  const thumbnail = getCatalogThumbnailUrl(src)
  const url = fallback ? src : thumbnail

  useEffect(() => {
    if (!ref.current) return
    return observeImage(ref.current, setPriority)
  }, [])

  return (
    <span ref={ref} className="catalog-image" data-image-state={status}>
      {status !== 'loaded' && <span className="catalog-image-placeholder" aria-hidden="true"><ImageIcon size={22} strokeWidth={1.2} /></span>}
      {priority && status !== 'error' && (
        <img
          src={url}
          alt={alt}
          className={className}
          loading="eager"
          fetchPriority={priority}
          decoding="async"
          onLoad={() => setStatus('loaded')}
          onError={() => {
            if (!fallback && thumbnail !== src) setFallback(true)
            else setStatus('error')
          }}
        />
      )}
      {status === 'error' && <span className="sr-only">{alt} 사진을 불러오지 못했어요.</span>}
    </span>
  )
}
