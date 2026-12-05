import { createWebViewNavigationScript } from '../navigation/webViewNavigation'

/** 기존 옷장과 하위 화면에서는 필터·편집 상태를 유지하고, 다른 탭의 목록에서는 기존 라우터 이동 형식으로 옷장을 연다. */
export function createSharedWardrobePhotoNavigationScript(loadKey: string) {
  return `
    (function () {
      if (window.__closetBundleLoadKey !== ${JSON.stringify(loadKey)}) return;
      var mode = window.ClosetRuntimeConfig && window.ClosetRuntimeConfig.routerMode;
      var path = mode === 'hash' ? window.location.hash.slice(1).split('?')[0] : window.location.pathname;
      var pathParts = path.split('/').filter(Boolean);
      if (pathParts.length <= 1 && path !== '/closet') {
        ${createWebViewNavigationScript('/closet?sharedPhotos=1')}
      }
      window.dispatchEvent(new Event('closet:native-shared-wardrobe-photos'));
    })();
    true;
  `
}
