import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 배포 웹은 동일 출처의 모듈만 실행한다. 앱은 번들 생성 시 별도의 문서를 구성한다.
function browserPolicy(apiUrl: string): Plugin {
  const origin = new URL(apiUrl, 'https://relative.invalid')
  const apiSource = origin.origin === 'https://relative.invalid' ? '' : origin.origin
  if (!['https:', 'http:'].includes(origin.protocol)) throw new Error('API 주소를 확인해주세요.')
  const policy = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "object-src 'none'", "base-uri 'none'", "frame-src 'none'", "form-action 'self'",
    "font-src 'self' data:", "img-src 'self' https: data: blob:",
    `connect-src 'self' https://imagedelivery.net https://upload.imagedelivery.net data: blob: ${apiSource}`,
  ].join('; ')
  return {
    name: 'browser-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
      ],
    },
  }
}

export default defineConfig(({ mode }) => {
  const isNativeWebBundle = process.env.CLOSET_NATIVE_WEB_BUNDLE === '1'

  return {
    base: isNativeWebBundle ? './' : '/',
    plugins: [
      react(), tailwindcss(),
      !isNativeWebBundle && browserPolicy(loadEnv(mode, process.cwd()).VITE_API_URL ?? 'http://localhost:4000'),
    ],
    preview: { headers: { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' } },
    build: {
      modulePreload: isNativeWebBundle ? false : undefined,
    },
  }
})
