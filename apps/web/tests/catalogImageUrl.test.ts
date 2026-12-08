import assert from 'node:assert/strict'
import test from 'node:test'
import { getCatalogThumbnailUrl } from '../src/lib/catalogImageUrl'

test('공개 Cloudflare 이미지의 마지막 variant만 썸네일로 바꾼다', () => {
  assert.equal(getCatalogThumbnailUrl('https://imagedelivery.net/account/image/public'), 'https://imagedelivery.net/account/image/thumbnail')
})

test('서명 URL, 외부 이미지와 다른 variant는 그대로 유지한다', () => {
  for (const url of [
    'https://imagedelivery.net/account/image/public?token=example',
    'https://imagedelivery.net/account/image/origin',
    'https://imagedelivery.net/account/image/thumbnail',
    'https://example.com/account/image/public',
    'https://imagedelivery.net.example.com/account/image/public',
    'data:image/png;base64,test',
    '/images/public',
  ]) assert.equal(getCatalogThumbnailUrl(url), url)
})
