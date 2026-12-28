import { useLayoutEffect, useState, type CSSProperties } from 'react'

/** 키보드가 레이아웃을 줄이지 않고 덮는 WebView에서도 입력창과 하단 행동을 보이는 영역 안에 둔다. */
export function useKeyboardViewport(open = true) {
  const [bounds, setBounds] = useState<CSSProperties>()

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!open || !viewport) return

    function update() {
      if (!viewport) return
      // 확대 제스처에 맞춰 대화상자 크기까지 줄이지 않는다.
      setBounds(viewport.scale === 1 && viewport.height < window.innerHeight
        ? { top: viewport.offsetTop, height: viewport.height, bottom: 'auto' }
        : undefined)
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [open])

  return bounds
}
