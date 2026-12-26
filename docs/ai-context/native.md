# 네이티브 맥락

## 화면과 번들

[App.tsx](../../apps/native/src/App.tsx)는 Expo·React Native 앱의 권한 안내·인증·연결 오류·메인 화면을 전환한다. 초기 화면 준비와 스플래시 해제를 연결하며, 로그인 후 [NativeWebViewScreen.tsx](../../apps/native/src/components/native-webview/NativeWebViewScreen.tsx)가 웹 번들을 표시한다. 첫 설치의 알림·위치 안내는 [NativePermissionPrompt.tsx](../../apps/native/src/components/native-permission/NativePermissionPrompt.tsx)에서 권한별 심볼·안내·선택 버튼을 표시한다. 권한 안내 중에는 시작 화면의 준비 문구를 숨기며, OS 권한 요청과 안내 순서는 기존 호스트가 관리한다.

브랜드는 웹과 동일한 Espresso × Washed Red를 사용한다. [wearroomTheme.ts](../../apps/native/src/theme/wearroomTheme.ts)의 의미별 색상과 [Expo 앱 설정](../../apps/native/app.json)의 정적 시작 화면·앱 아이콘을 기준으로 한다. SVG 원본에서 내보낸 PNG를 앱 자산으로 사용한다. 아이콘은 워시드 레드 바탕의 에스프레소 옷걸이이며, 적응형 Android 아이콘은 별도의 전경 자산을 사용한다.

정적 시작 화면은 코랄 배경 중앙의 280pt 로고 캔버스(`studio-rail-splash.png`)다. 로그인 준비 및 WebView 로딩에서도 [WardrobeProgressHero.tsx](../../apps/native/src/components/wardrobe/WardrobeProgressHero.tsx)의 동일 자산을 창 중앙에 배치하며, 이미지와 좌표가 준비된 프레임에서 시작 화면을 닫는다. 실제 번들을 내려받는 경우에만 진행값에 따라 중앙의 에스프레소 면이 넓어지며 같은 위치의 로고가 반전된다. 일반 실행·로그인 후 WebView 준비 중에는 코랄 로고와 준비 안내를 유지하고 작은 상태 점으로 진행 중임을 표시한다. 첫 WebView 프레임이 준비되면 양쪽 패널이 열려 실제 화면을 드러낸다. 로그인 전환도 같은 패널을 사용하고, 동작 감소 설정에서는 모션을 생략한다.

WebView 및 로딩 안내는 세이프 영역을 기준으로 배치한다. 별도 단계 막대 대신 배경 면의 너비가 진행 상태를 나타낸다. 로그인 확인에서 측정한 하단 안전 영역 여백을 WebView 로딩 안내에 전달해 새 Safe Area 적용이 늦어도 안내의 위치가 바뀌지 않게 한다. 이전 측정값이 없거나 창 높이가 달라졌거나 오류 화면이면 해당 화면의 Safe Area를 사용한다. 로그인·오류 복구 화면은 밝은 캔버스로 표시한다.

[sync-web-build.mjs](../../apps/native/scripts/sync-web-build.mjs)는 웹 빌드에서 `apps/native/src/generated/webBundle.ts`를 생성한다. WebView의 기준 주소는 `https://closet.native/`다. 웹 개발 서버와 앱 안의 번들은 별개이며, `pnpm native:web:sync`는 번들 생성 후 실행 앱을 다시 불러온다.

원격 웹 번들·강제 업데이트 정책·R2 경로·GitHub 설정·검증 명령은 [웹 번들·앱 업데이트](web-bundle-updates.md)에 있다. local은 내장 번들을, dev/prod는 채널·호환성·해시를 검사한 로컬 저장본을 사용한다. 현재 버전은 `apps/native/app-versions.json`, 스토어 강제 업데이트 정책은 `apps/native/minimum-app-versions.json`이다.

## 브리지와 기기 기능

| 역할 | 위치 |
| --- | --- |
| 웹 호출 인터페이스 | [native-bridge/types.ts](../../apps/web/src/native-bridge/types.ts)와 같은 폴더의 기능별 함수 |
| 주입 API·메시지 분기 | [injectedScript.ts](../../apps/native/src/webview/bridge/injectedScript.ts), [bridge/index.ts](../../apps/native/src/webview/bridge/index.ts) |
| 요청 형식·검증·응답 | `apps/native/src/webview/bridge`의 `types.ts`, `messageGuards.ts`, `responses.ts` |
| 인증·권한·알림 | `apps/native/src/auth`, `src/permissions`, `src/notifications` |
| 앱 기능·권한 상태 노출 | [appInfoBridge.ts](../../apps/native/src/webview/bridge/appInfoBridge.ts) |

브리지는 GraphQL 전송, 촬영, 위치, 권한, 앱 설정, 인증 동기화, 광고, 외부 링크를 연결한다. 요청 ID에 따른 응답·시간 제한·GraphQL 취소 경로가 있다. 네이티브 GraphQL은 앱 환경의 API 주소와 네이티브 세션을 사용한다.

iOS 앱에 [PreviewSubmissionModule.swift](../../apps/native/modules/preview-submission/ios/PreviewSubmissionModule.swift)가 포함되어 있으면 `requestPreviewStart`와 `preview-submission-in-background`를 제공한다. `StartOutfitPreview`를 보내기 전에 UIKit에 실행 시간 연장을 요청하고 접수 응답·취소·시간 초과나 iOS 실행 시간 만료 시 해제한다. 접수 요청은 기존 GraphQL 주소와 세션을 사용한다. 이 기능을 설치하려면 네이티브 iOS 빌드가 필요하다. 구버전 iOS·Android·브라우저는 일반 전송 경로를 사용한다.

[WebView 정책](../../apps/native/src/webview/bridge/webViewPolicy.ts)은 내장·업데이트 문서의 `https://closet.native` 출처에서만 준비 신호와 브리지 요청을 처리한다. 주입과 응답도 최상위 내부 문서로 제한한다. `originWhitelist`는 WebView 라이브러리의 자동 외부 실행을 피하기 위해 모든 이동을 앱 콜백으로 보내고, 콜백은 내부 주소만 WebView에 남기며 HTTP·HTTPS·메일·전화만 기기 앱에 전달한다. 검사는 `pnpm --filter @closet/api exec node --import tsx --test ../native/scripts/webview-policy.test.mjs`를 사용한다.

네이티브는 SecureStore의 세션으로 GraphQL을 전송한다. WebView 시작 시 기존 로그인 키에는 `native-session:`으로 시작하는 임의 식별자를 기록한다. 같은 세션의 WebView 재로딩은 식별자를 유지하고, 로그인 전환 시 문서를 교체하고 이전 문서에 대한 응답을 폐기한다. 권한 상태 조회와 시스템 권한 요청은 분리되어 있고, 허용된 로그인 기기는 푸시 토큰을 등록한다. 카메라·위치 결과는 성공 외에 취소·거절·오류 등을 상태값으로 전달한다.

옷 사진 추가창의 ‘앨범에서 선택’은 `selectWardrobePhotos`를 제공하는 앱에서 시스템 사진 보관함을 바로 연다. 선택한 사진은 [wardrobeAlbumBridge.ts](../../apps/native/src/webview/bridge/wardrobeAlbumBridge.ts)에서 한 장씩 전달하고 선택 완료 시 기존 등록 대기열에 넣는다. JPEG·PNG·WebP 파일은 그대로 읽으며 HEIC·HEIF는 JPEG로 변환한다. 브리지가 없는 앱과 웹에서는 파일 입력을 사용한다. 이미지 드롭·붙여넣기도 기존 사진 검증과 분석을 거친다. macOS Finder에서 iOS 시뮬레이터 창으로 떨어뜨린 이미지는 사진 앱에 가져오므로 앨범에서 선택할 수 있다.

외부 앱의 이미지·스크린샷은 iOS Share Extension과 Android `ACTION_SEND`/`ACTION_SEND_MULTIPLE` 수신기를 통해 받는다. [wardrobe-share 모듈](../../apps/native/modules/wardrobe-share)은 앱이 닫혀 있어도 기기 내부에 파일을 수집한다. iOS에서는 사용자에게 수집 완료를 안내하고 사용자가 웨어룸을 열면 App Group 저장소를 조회하며, Android에서도 보호된 앱 저장소에 복사한 뒤 수집 완료를 안내하고 공유 원본 앱으로 돌아간다. 환경별 App Group·확장 ID는 [with-wardrobe-share.cjs](../../apps/native/plugins/with-wardrobe-share.cjs)가 네이티브 빌드 때 생성한다. 한 번에 최대 20장, 대기 최대 40장 및 총 100MB/장당 10MB까지 받으며 iOS HEIC/HEIF는 JPEG로 변환한다. 공유 수신 기능이 있는 앱은 `wardrobe-share` capability와 `getSharedWardrobePhotos`, `acknowledgeSharedWardrobePhotos`를 제공한다. 수집함 지원 빌드는 `wardrobe-share-inbox` capability와 `getSharedWardrobePhotoInbox`, `getSharedWardrobePhotoThumbnails`를 제공한다. `getSharedWardrobePhotos`는 선택 UUID 목록을 받을 수 있다.

[공유 브리지](../../apps/native/src/webview/bridge/sharedWardrobePhotoBridge.ts)는 수집함 목록의 UUID·파일명·MIME을 전달하며 원본 파일을 이때 읽지 않는다. 썸네일은 요청한 UUID에 대해 기기에서 최대 긴 변 256px·128KiB의 JPEG로 만들어 한 번에 최대 12장 전달한다. 사용자가 고른 사진의 원본만 ID와 base64로 한 장씩 전달하고 해당 ID만 정리한다. 웹 준비·로그인·앱 전경 상태에서 확인하며, 기존 옷장과 하위 화면의 경로를 유지하고 다른 최상위 탭에서는 옷장을 연다. 하위 화면에는 공유 사진 안내를 표시한다. 공유 브리지의 조회·정리는 내부 웹 origin과 로그인 세션이 있는 요청만 처리한다. 옷장에는 수집 안내만 표시하며 사용자가 수집함에서 확인하고 사진을 고르면 기존 사진 자르기·분석·등록 흐름에 연결한다. 공유 수신이나 옷장 진입만으로 분석 요청을 시작하지 않는다. 대기 사진은 앱 설치 환경의 기기 저장소에 속하며 실제 옷장 저장 성공 또는 사용자의 명시적인 원본 정리 전까지 유지한다. 계정에 저장하는 작업은 로그인 후 사용자가 기존 등록 절차에서 확인해야 한다. iOS 공유 확장은 이미지·웹 URL 혼합 공유에도 활성화한다. 실제 이미지 파일을 우선 수집하고 파일을 담지 못했을 때만 공유된 HTTPS 주소 하나를 아이폰에서 직접 조회한다. 쿠키·인증 없이 요청하고, HTTPS 호스트·응답 MIME·10MB 상한·시간 제한과 기존 이미지 저장소 검증을 적용한다. 일반 상품 페이지 HTML, 로그인 필요 주소는 수집하지 않으며 사진 자체 또는 스크린샷 공유를 안내한다. Android는 기존 파일 공유를 유지한다. 서버 영속 분석 작업 큐는 별도 기능이다. 검사는 `pnpm --filter @closet/api exec node --import tsx --test ../native/scripts/shared-wardrobe-photo-bridge.test.mjs`와 `node --test apps/native/modules/wardrobe-share/tests/platform-config.test.cjs`, `tests/wardrobe-share-intake.spec.ts`이며, iOS App Group과 확장 대상의 서명·실기기 공유 메뉴는 네이티브 빌드에서 별도 확인한다.

iOS 17 이상에서 [WardrobeCutoutModule.swift](../../apps/native/modules/wardrobe-cutout/ios/WardrobeCutoutModule.swift)를 포함한 빌드는 `wardrobe-cutout`과 `removeWardrobePhotoBackground`를 제공한다. 등록 확인에서 사용자가 요청하면 Vision이 기기에서 투명 PNG를 만든다. WebView는 요청 시간 초과나 취소 뒤 도착한 결과를 무시하고, 미지원 환경과 실패에서는 원본으로 등록할 수 있다.

## 준비 신호와 화면 이동

브리지 설치 완료인 `closet:native-bridge-ready`와 웹 앱 준비 완료인 `closet:web-app-ready`는 별개다. WebView는 웹 앱 준비 전에 받은 이동 요청을 보관했다가 처리한다. 웹 준비 신호의 로드 키가 현재 WebView와 일치해야 번들을 확정하며, 신호 재요청·재로딩·이전 번들 복구는 `src/webBundle/webViewReadyRecovery.ts`와 `NativeWebViewScreen.tsx`에 있다.

`closet:web-first-frame`은 네이티브가 현재 WebView에 주입한 코드에서 보내는 표시 전용 신호다. 같은 로드 키에서만 수락하며 로딩 화면을 닫는 데 사용한다. 번들 확정과 복구는 웹 앱 준비 신호를 기준으로 처리한다.

앱 복귀 시 웹에 상태·재활성 이벤트를 전달해 작업과 날씨를 다시 확인한다. [notificationNavigation.ts](../../apps/native/src/notifications/notificationNavigation.ts)는 알림 경로를 정규화하고 실행 중 룩북 완료 알림의 자동 이동을 생략한다. 딥 링크는 [deepLinks.ts](../../apps/native/src/navigation/deepLinks.ts), hash/browser 이동은 `webViewNavigation.ts`, 외부 링크는 `externalLinkBridge.ts`에 있다.

알림·딥 링크는 앱이 활성 상태이고 WebView 준비가 끝날 때 현재 문서에 전달한다. [webViewNavigation.ts](../../apps/native/src/navigation/webViewNavigation.ts)는 마지막 경로를 보관하고 같은 로드 키와 이동 번호의 `closet:web-navigation-delivered` 응답에서 해제한다. 수신 확인 없이 문서가 다시 준비되거나 앱이 다시 활성화되면 경로를 재전달한다. hash 이동은 History API로 주소를 바꾸고 `popstate`를 전달한다. 새 방문 기록에는 React Router가 이동 거리와 스크롤 복원에 사용하는 순번과 키를 저장한다.

`wardrobe-rediscovery` 푸시는 `/closet/rediscovery`만 허용하며 수신 즉시 화면을 바꾸지 않는다. 사용자가 누르면 기존 마지막 알림 복구·인증·웹 준비 대기 경로를 거쳐 전체 화면 재발견 목록을 연다. `notification-navigation.test.mjs`에서 전용 경로·외부 경로 거절·전면 자동 이동 생략을 검사한다.

## 빌드 환경과 검사

| 설정 | 위치 |
| --- | --- |
| 앱 이름·식별자·URL scheme의 환경별 구분 | [appVariant.cjs](../../apps/native/config/appVariant.cjs) |
| Expo 앱 설정·광고 plugin·extra | [app.config.js](../../apps/native/app.config.js) |
| EAS 빌드 프로필의 환경 선택 | [eas.json](../../apps/native/eas.json) |
| 선택한 환경의 변수 전달 | [build-environment.mjs](../../apps/native/scripts/build-environment.mjs), `metro.config.js` |

환경은 `WEAROOM_APP_ENV`로 선택하며 local은 `.env`, development는 `.env.development`, production은 `.env.production` 하나를 사용한다. 선택한 `EXPO_PUBLIC_API_URL`은 웹 번들의 `VITE_API_URL`에도 전달된다. 다른 환경의 `EXPO_PUBLIC_*` 값은 가져오지 않는다.

관련 검사는 `apps/native/scripts`의 브리지·권한·알림·광고·번들·환경 테스트다. 네이티브 `typecheck`는 웹 빌드·번들 생성을 먼저 수행한다. TypeScript 직접 import 테스트의 로더와 개별 실행 명령은 [개발과 검증](development.md#단위-테스트와-통합-테스트)에 있다.

## iOS 빌드 확인과 Xcode 이름

`native:ios:dev`와 `native:ios:prod`는 `app-versions.json`에서 해당 채널의 iOS 버전을 읽고 앱 이름·버전·식별자와 해당 채널의 강제 업데이트 최소 버전·활성 여부·스토어 URL·웹 번들 최소 네이티브 버전을 로컬 JSON 기준으로 표시한다. 웹 번들 호환 기준이나 활성 강제 업데이트 정책의 최소 버전보다 낮은 빌드는 확인 질문 전에 중단한다. 대화형 터미널에서 `y` 또는 `yes`를 입력해야 웹 생성·prebuild·서명을 시작한다. 빈 입력이나 다른 답은 취소하고, 비대화형 실행은 거절한다. local은 확인을 생략하고 Metro를 실행해 시뮬레이터에 설치된 로컬 개발 앱에 연결한다. `pnpm native:ios:install`과 `pnpm native:ios:simulator`는 동일한 설치 명령이다. 기존 앱을 삭제하지 않고 로컬 환경의 웹 번들을 생성하고 개발용 워크스페이스를 잠시 보관한 상태에서 prebuild·기본 Debug 빌드·시뮬레이터 설치를 실행한다. 설치 뒤 `pnpm native:ios:local`로 Metro에 연결한다. dev와 prod 명령은 각각 `apps/native/ios/웨어룸(T).xcworkspace`, `apps/native/ios-prod/웨어룸.xcworkspace`를 준비하고 종료한다. dev 워크스페이스는 `ios-dev`의 프로젝트와 Pods를 참조한다. 세 환경의 네이티브 프로젝트와 Pods는 각자 해당 폴더에 있다. dev·prod 내장 웹 번들도 채널별로 생성하고 Xcode에서 빌드할 때 해당 채널의 번들을 사용한다.

설치 표시 이름은 개발 `웨어룸(T)`, 운영 `웨어룸`이다. Xcode scheme도 개발 `웨어룸(T)`, 운영 `웨어룸`이다. Xcode 제품 이름은 개발 `wearroomT`, 운영 `wearroom`이다. local scheme·제품은 `wearroomL`이고 설치 표시 이름은 기존 `wearroom(L)`이다. `plugins/with-ios-build-identity.cjs`가 prebuild 때 기존 타깃·서명을 유지하면서 현재 환경의 scheme과 `MARKETING_VERSION`을 갱신한다. Xcode 프로젝트와 앱 타깃도 개발 `웨어룸(T)`, 운영 `웨어룸`이다. dev·prod 명령은 prebuild 후 프로젝트와 타깃 이름을 바꾸고 Pods 연결을 갱신한다. 다음 prebuild는 해당 환경의 프로젝트를 Expo가 사용하는 기본 프로젝트 이름으로 복구한 뒤 실행한다. iOS 준비 명령은 선택한 환경과 공개 설정을 각 iOS 폴더의 `.xcode.env`에 반영해, Xcode에서 별도로 Archive할 때도 Expo 설정과 JS 번들이 같은 환경을 사용하게 한다. Xcode에서 현재 환경의 scheme을 선택하며, 실행 명령도 `--scheme`을 명시한다. 버전 변경은 `app-versions.json`을 수정한 뒤 해당 명령을 다시 실행한다. 빌드 번호는 기존 설정을 유지한다. 검사는 `pnpm --filter @closet/native test:ios-build`다.
