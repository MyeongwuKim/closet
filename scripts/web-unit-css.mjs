import { registerHooks } from 'node:module'

// Node에서 웹 컴포넌트를 정적 렌더링할 때 CSS의 브라우저용 부수 효과만 생략한다.
// 모듈 경로 해석은 기본 로더에 맡겨 존재하지 않는 import는 여전히 실패한다.
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && new URL(url).pathname.endsWith('.css')) {
      return { format: 'module', source: '', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
