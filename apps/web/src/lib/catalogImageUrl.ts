/** Cloudflare Images의 공개 전달 URL에서만 목록용 variant를 선택한다. 서명 URL과 외부 이미지는 변경하지 않는다. */
export function getCatalogThumbnailUrl(src: string): string {
  try {
    const url = new URL(src)
    if (url.protocol !== 'https:' || url.hostname !== 'imagedelivery.net' || url.search || url.hash) return src
    const segments = url.pathname.split('/')
    if (segments.length !== 4 || !segments[1] || !segments[2] || segments[3] !== 'public') return src
    segments[3] = 'thumbnail'
    url.pathname = segments.join('/')
    return url.toString()
  } catch {
    return src
  }
}
