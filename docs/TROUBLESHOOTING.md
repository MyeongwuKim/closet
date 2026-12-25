# 트러블슈팅

각 사례의 날짜는 기존 기록을 따랐다. 사용자 제보와 AI 에이전트가 재현·검증한 결과를 구분하고, 후속 측정은 해당 사례에 덧붙였다.

## 2026-11-28 — 옷 사진을 분석하다가 Cloud Run 메모리 한도를 넘어 등록이 중단됨

### 문제

사용자가 지적한 서버 메모리 문제를 AI가 [당시 기록](../README.md)과 커밋 `f369a2f`로 확인했다. 약 125 KiB의 코트 사진은 로컬에서 처리됐지만 앱에서는 등록 전에 분석이 중단됐다. 같은 시각 Cloud Run 컨테이너는 512 MiB 한도를 넘어 628 MiB를 사용한 뒤 종료됐다.

### 원인

서버가 옷을 분류하면서 배경 제거용 BEN2 모델도 메모리에 올렸다. 작은 압축 사진도 처리할 때는 디코딩한 이미지와 추론용 메모리가 필요했다. 모델을 계속 유지했기 때문에 반복 실행 후 메모리 사용량이 높았지만 누수 여부는 확인되지 않았다.

### 해결

신규 등록에서는 서버가 옷 분류만 수행한다. 배경 제거를 선택하면 지원되는 iOS 17 이상 기기에서 Apple Vision으로 처리한다. 원본은 항상 저장하고 편집한 사진은 옷장 표시용으로 따로 연결한다. 기존 호환 API의 배경 제거 경로는 유지했다.

### 개선 결과

기기가 배경 제거를 지원하지 않거나 처리에 실패해도 원본으로 등록할 수 있다. 룩북 생성은 계속 서버가 담당하며 원본 URL을 우선 사용한다. 원본이 없는 이전 등록분에는 표시 사진을 사용한다.

### 검증

당시 Mac의 API 메모리는 실행 전 약 240 MiB, 첫 실행 후 약 2.9 GiB, 두 번째와 세 번째 실행 후 약 4.9 GiB였다. 이는 README에 남은 로컬 측정값으로 Cloud Run의 요구 용량을 뜻하지 않는다. Mac에서는 같은 사진을 Vision으로 처리해 1000×1200 투명 PNG를 생성했다.

원본 단독 저장, 편집본 동시 저장, 처리 실패 후 원본 등록을 자동 검사했다. 12월 5일 AI가 재검증한 옷장·분류 32개, 브리지 12개, 룩북·워커·AI 통신 44개가 통과했다. 실제 iPhone의 처리 결과와 변경 후 Cloud Run 메모리는 측정하지 않았다.

### 관련 코드

- [backgroundRemover.ts](../apps/api/src/features/classification/backgroundRemover.ts)
- [classification.service.ts](../apps/api/src/features/classification/classification.service.ts)
- [classifyClothing.ts](../apps/web/src/features/closet/api/classifyClothing.ts)
- [WardrobeCutoutProcessor.swift](../apps/native/modules/wardrobe-cutout/ios/WardrobeCutoutProcessor.swift)
- [useWardrobePhotoCutout.ts](../apps/web/src/features/closet/hooks/useWardrobePhotoCutout.ts)
- [saveWardrobeItem.ts](../apps/web/src/features/closet/api/saveWardrobeItem.ts)
- [outfit-preview.service.ts](../apps/api/src/features/outfit/outfit-preview.service.ts)

## 2026-12-05 — 공유 확장을 포함하면 iOS 앱 빌드가 실패함

### 문제

공유 확장은 단독으로 컴파일됐지만 앱에 포함해 시뮬레이터용 Debug 빌드를 실행하면 Xcode가 `Cycle inside closet` 오류로 중단됐다.

### 원인

공유 확장 복사가 광고 설정 스크립트 뒤에 있었다. 스크립트는 처리된 앱 설정 파일을 기다렸고, 설정 파일 처리는 다시 확장 복사를 기다렸다.

### 해결

AI가 프로젝트 생성 플러그인에서 공유 확장을 복사하는 단계만 광고 설정 앞으로 옮겼다. 프로젝트를 다시 생성해도 순서가 유지되도록 생성 규칙을 바꿨다.

### 개선 결과

확장과 앱이 서로의 완료를 기다리던 순환 의존성이 사라졌다. 빌드된 앱의 PlugIns 폴더에 공유 확장이 포함됐다.

### 검증

플랫폼 구성 테스트 4개가 통과했다. 로컬 prebuild와 `pod install` 후 시뮬레이터용 `wearroomL` 빌드에 성공했다. 서명을 끈 빌드여서 실기기 공유 메뉴와 App Group 권한은 검증하지 않았다.

### 관련 코드

- [with-wardrobe-share.cjs](../apps/native/plugins/with-wardrobe-share.cjs)
- [platform-config.test.cjs](../apps/native/modules/wardrobe-share/tests/platform-config.test.cjs)

## 2026-12-05 — 공유 사진 자르기를 닫아도 본문 스크롤이 잠길 수 있음

### 문제

AI가 수집함과 사진 자르기 화면을 함께 닫는 흐름을 검토하다가 분석 시작 후에도 본문을 스크롤하지 못할 가능성을 발견했다.

### 원인

두 화면이 각각 본문의 스크롤 상태를 저장했다. 수집함이 먼저 잠금을 풀면 자르기 화면이 닫히면서 수집함의 잠금 값인 `hidden`을 다시 적용할 수 있었다.

### 해결

수집함에서 연 자르기 화면은 별도로 잠그지 않고 수집함이 잠금과 복원을 맡도록 했다. 단독 자르기는 기존 방식을 유지한다.

### 개선 결과

자르기만 취소하면 수집함의 잠금이 유지되고, 수집함까지 닫으면 원래 본문 스크롤 상태로 돌아온다.

### 검증

분석·저장 완료와 자르기 취소 후 복귀, 단독 자르기 검사가 통과했다. 모의 GraphQL과 브리지를 사용했다. 수정 전 실패 순서와 실기기 동작은 별도로 재현하지 않았다.

### 관련 코드

- [WardrobePhotoCropDialog.tsx](../apps/web/src/features/closet/components/WardrobePhotoCropDialog.tsx)
- [SharedWardrobePhotoInboxPage.tsx](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)
- [wardrobe-share-intake.spec.ts](../tests/wardrobe-share-intake.spec.ts)

## 2026-12-05 — 아이폰 웹 이미지 공유 메뉴에서 웨어룸이 보이지 않음

### 문제

사용자는 사진 앱에서는 웨어룸이 보이지만 웹 이미지를 길게 눌러 공유하면 나타나지 않는다고 제보했다.

### 원인

기존 확장은 이미지 형식만 선언해 URL이나 여러 형식을 함께 제공하는 공유를 처리하지 못했다. 해당 웹페이지가 실제로 전달한 형식은 확인하지 못했다.

### 해결

AI가 공유 확장의 활성화 규칙을 버전 2로 바꾸고 웹 URL 한 개를 허용했다. 이미지 파일을 우선 받고 파일이 없을 때만 기기에서 HTTPS 주소를 조회한다. 인증 정보와 쿠키를 보내지 않고 크기·형식·시간을 제한한다.

### 개선 결과

직접 이미지 주소를 처리할 수 있게 됐다. 이미지와 URL이 함께 와도 중복 수집을 피하고 HTML 상품 페이지는 거부한다.

### 검증

구성 테스트 5개와 모의 URLSession의 이미지·HTML·실패·크기 초과·빈 응답 검사, 시뮬레이터 SDK의 Swift 타입 검사가 통과했다. 실기기 Safari의 메뉴 노출과 저장은 미확인이다.

### 관련 코드

- [with-wardrobe-share.cjs](../apps/native/plugins/with-wardrobe-share.cjs)
- [WardrobeShareViewController.swift](../apps/native/modules/wardrobe-share/ios-extension/WardrobeShareViewController.swift)
- [web-image-download.test.swift](../apps/native/modules/wardrobe-share/tests/web-image-download.test.swift)

## 2026-12-08 — 공유 수집함을 닫거나 분석을 시작해도 옷장으로 돌아가지 않음

### 문제

사용자가 외부 URL로 담은 사진의 수집함에서 뒤로가기가 되지 않고 분석을 시작해도 자르기 화면이 남는다고 제보했다.

### 원인

닫기와 분석 접수 모두 브라우저의 이전 방문 기록에 의존했다. AI가 기록 이동이 전달되지 않는 조건을 재현하자 분석 요청은 전송됐지만 수집함 주소가 그대로 남았다.

### 해결

네이티브 WebView에서는 검색어와 계절 조건을 담은 옷장 주소로 현재 기록을 교체했다. 일반 브라우저에서는 기존 기록 이동을 유지했다.

### 개선 결과

방문 기록을 이동할 수 없어도 수집함이 닫히고 옷장에서 분석 결과를 확인할 수 있다.

### 검증

수정 전 회귀 테스트 2개가 실패했고 수정 후 Playwright 24개와 웹 타입 검사·ESLint가 통과했다. 모의 브리지와 GraphQL로 확인했다. 실제 iOS에서 기록 이동이 실패한 원인은 확인되지 않았다.

### 관련 코드

- [SharedWardrobePhotoInboxPage.tsx](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)
- [wardrobe-share-intake.spec.ts](../tests/wardrobe-share-intake.spec.ts)

## 2026-12-08 — 추천 API가 정상 응답해도 모델 전환 검사가 실패함

### 문제

GPT-5 mini 종료에 대비해 사용자와 GPT-6 Luna를 먼저 검증하기로 했다. 오늘 추천 요청은 HTTP 200으로 응답했고 유효한 후보를 골랐지만 실제 API 검사는 실패했다.

### 원인

검사는 모델이 설명까지 반환하던 이전 응답 구조를 기대했다. 현재 모델은 후보 번호만 선택하고 서버가 설명을 만든다. 색감 명칭도 검사 대상이던 설명 대신 제목에 들어간다.

### 해결

AI가 검사를 후보 선택과 서버가 만든 제목·설명에 맞추고 푸시 설정 조회는 메모리로 대체했다. 분류·사이즈표·추천의 공통 모델을 `gpt-6-luna`, 추론 강도를 `low`로 설정하고 결과와 사용권 재사용 키에 모델 설정을 포함했다.

### 개선 결과

현재 추천 응답으로 호환성을 검사할 수 있게 됐다. 기존 기록은 보존하면서 모델 설정이 다른 요청은 이전 결과와 구분한다.

### 검증

모의·단위 테스트 104개와 API·실제 AI 검사 코드의 타입 검사가 통과했다. 사용자 승인 후 합성 티셔츠·사이즈표와 오늘 코디·스타일 추천 요청도 성공했다. 모델 간 정확도 비교는 하지 않았다. 당시 개발 서버 상태 조회에는 이전 모델이 표시돼 배포 반영은 확인되지 않았다.

### 관련 코드

- [openai-model.ts](../apps/api/src/lib/ai/openai-model.ts)
- [fixture.ts](../tests/ai-api/fixture.ts)
- [color-recommendations.api.spec.ts](../tests/ai-api/color-recommendations.api.spec.ts)

## 2026-12-08 — 로컬 iOS 앱 실행 시 다른 워크스페이스를 선택해 빌드가 실패함

### 문제

사용자가 `expo run:ios`를 실행하면 시뮬레이터에 앱을 설치하기 전에 빌드가 종료 코드 65로 실패했다.

### 원인

Expo가 별도 개발 프로젝트를 가리키는 `ios/웨어룸(T).xcworkspace`에서 존재하지 않는 `closet` 스킴을 찾았다. 로컬 Debug 앱에 필요한 스킴은 `wearroomL`이었다.

### 해결

AI가 기존 환경 선택과 워크스페이스 임시 보관·복원 절차를 재사용하는 `pnpm native:ios:simulator` 명령을 추가했다.

### 개선 결과

로컬 시뮬레이터용 앱을 빌드하고 설치한 뒤 개발용 워크스페이스를 복원할 수 있다. 이미 설치된 앱에 연결할 때는 계속 `pnpm native:ios:local`을 사용한다.

### 검증

iPhone 16 Pro 시뮬레이터에서 프로젝트 생성, Debug 빌드, 설치와 Metro 번들 실행을 확인했다. 개발용 Xcode 진입점도 복원됐다. 실기기 설치는 검사 범위에서 제외했다.

### 관련 코드

- [package.json](../package.json)
- [package.json](../apps/native/package.json)
- [run-ios.mjs](../apps/native/scripts/run-ios.mjs)

## 2026-12-08 — 로그인 후 시작 애니메이션이 중간에 멈춘 것처럼 보임

### 문제

사용자는 로그인 직후 문이 열리는 동작이 시작됐다가 준비 안내에서 오래 멈춰 보인다고 제보했다.

### 원인

AI가 확인한 화면은 번들 다운로드가 없는 일반 실행에서도 갈색 영역을 92%까지 확장했다. 이후 WebView의 첫 화면이 준비될 때까지 같은 상태를 유지해 진행이 멈춘 것처럼 보였다.

### 해결

일반 실행과 로그인 직후에는 작은 활동 표시만 보여 주고 첫 화면 준비 신호가 오면 색상 반전과 문 열림을 이어서 실행한다. 다운로드 중에만 실제 진행 단계에 맞춰 갈색 영역을 넓힌다.

### 개선 결과

준비 시간이 길어져도 문 열림이 중간에서 멈추지 않는다. 화면을 표시하는 조건과 권한 요청 시점은 유지했다.

### 검증

iPhone 16 Pro 시뮬레이터의 컴포넌트 미리보기에서 권한 안내, 지연된 준비 상태와 완료 후 전환을 확인했다. 시작 화면·권한 테스트 8개, 번들·복구 테스트 20개와 네이티브 타입 검사가 통과했다. 준비 지연은 인위적으로 설정했으며 로그인 소요 시간은 측정하지 않았다.

### 관련 코드

- [NativeWebViewLoading.tsx](../apps/native/src/components/native-webview/NativeWebViewLoading.tsx)
- [WardrobeProgressHero.tsx](../apps/native/src/components/wardrobe/WardrobeProgressHero.tsx)

## 2026-12-08 — 옷장과 코디북을 열면 첫 화면 사진이 늦게 표시됨

### 문제

사용자가 목록에서 사진을 오래 기다린다고 제보했다. AI가 모바일 브라우저에서 데이터 응답을 250ms, 이미지 응답을 1,200ms 지연시키자 화면 밖 사진까지 첫 페이지 20개를 모두 요청했다.

### 원인

브라우저의 기본 지연 로딩만으로는 화면 밖 요청이 충분히 줄지 않았다. 작은 카드에도 최대 1366×768 이미지를 내려받고 있었고, Cloudflare에 마련된 최대 400×400 썸네일을 활용하지 않았다.

### 해결

목록에서는 화면에서 160px 이내에 들어온 사진만 요청하고 보이는 사진을 우선한다. 카드 크기를 유지한 채 썸네일을 불러오고 실패하면 기존 주소로 복구한다. 상세·화보 및 외부·서명 URL은 유지했다.

### 개선 결과

캐시가 없는 첫 진입에서 첫 화면 사진이 모두 보이기까지 걸린 시간의 중앙값은 옷장에서 68.7%, 코디북에서 66.7% 줄었다. 아래 표의 전체 사진은 첫 화면에 보이는 옷장 6장, 코디북 4장을 뜻한다.

| 화면 | 첫 진입 첫 사진 | 첫 진입 전체 사진 | 캐시 재진입 첫 사진 | 캐시 재진입 전체 사진 |
| --- | ---: | ---: | ---: | ---: |
| 옷장 | 1,885 → 1,236ms (34.4% 감소) | 5,189 → 1,623ms (68.7% 감소) | 13.4 → 20.2ms | 19.4 → 36.3ms |
| 코디북 | 2,598 → 1,400ms (46.1% 감소) | 4,964 → 1,653ms (66.7% 감소) | 11.5 → 32.7ms | 17.7 → 49.0ms |

20장 응답 본문 합계는 1,171,206B에서 345,537B로 줄었다. 초기 요청은 옷장 18개에서 6개, 코디북 14개에서 6개로 감소했다. 캐시 재진입에서는 두 버전 모두 추가 다운로드가 없었지만 전체 사진 표시가 옷장 16.9ms, 코디북 31.3ms 늦어졌다. 지연 원인은 분리 측정하지 않았다.

### 검증

사용자 승인 후 AI가 실제 Cloudflare 응답을 로컬 HTTPS 서버에서 재생했다. Playwright Chromium 390×844에서 다운로드 1.5Mbps, 업로드 750Kbps, 지연 80ms로 고정하고 변경 전후 각 화면을 5회씩 측정했다. 탭 선택부터 표시까지의 값이며 실기기나 운영망의 개선율로 일반화할 수 없다.

별도 모의 응답 검사에서는 옷장·AI 코디북·아이템 코디북 모두 최초 요청이 20개에서 6개로 줄었다. 스크롤·실패 복구·배치·페이지 조회 등 E2E 9개, URL 변환 단위 테스트 2개, 웹 타입 검사와 변경 파일 lint가 통과했다.

### 관련 코드

- [CatalogImage.tsx](../apps/web/src/components/CatalogImage.tsx)
- [catalogImageUrl.ts](../apps/web/src/lib/catalogImageUrl.ts)
- [catalog-images.spec.ts](../tests/catalog-images.spec.ts)

## 2026-12-09 — 웹 번들 발행 전 단위 테스트 두 개가 실행되기도 전에 실패함

### 문제

개발용 R2 발행 CI 실행 `48079710353`에서 두 테스트 파일을 불러오지 못했다. AI가 로컬에서 `pnpm test:unit:web`으로 같은 오류를 재현했다.

### 원인

한 파일은 목록 사진 컴포넌트가 가져온 CSS를 Node가 읽지 못했다. 다른 파일은 최근 착용 설정에서 이미 제거된 저장 훅을 가져오고 있었다.

### 해결

웹 단위 검사에서만 CSS 로더를 적용해 실제 컴포넌트는 그대로 실행하고 스타일 로딩만 생략했다. 삭제된 훅에 해당하는 검사만 제거했다.

### 개선 결과

두 파일이 다시 실행되고 프로필·알림 저장 중 세션 변경 검사 15개도 유지됐다. 브라우저와 Vite 빌드에서는 기존 방식대로 CSS를 읽는다.

### 검증

당시 로컬 Node 24에서 웹 단위 217개, 발행 스크립트 21개, 네이티브 번들 20개, 오프라인 E2E 1개가 통과했다. 공용·네이티브 타입 검사와 웹 번들 빌드도 성공했다. 원격 CI 재실행과 실제 발행은 확인하지 않았다.

### 관련 코드

- [web-unit-css.mjs](../scripts/web-unit-css.mjs)
- [outfitCompletionActions.test.ts](../apps/web/tests/outfitCompletionActions.test.ts)
- [profileMutationSession.test.ts](../apps/web/tests/profileMutationSession.test.ts)

## 2026-12-12 — 주간 코디 저장이 일부 실패하면 성공한 날짜까지 다시 보낼 수 있음

### 문제

사용자가 여러 요일의 코디를 한 번에 저장하는 방식을 선택했다. 일부 날짜만 실패하면 이미 저장한 날짜를 유지하고 실패한 날짜만 다시 보낼 수 있어야 했다.

### 원인

AI가 확인한 저장 API는 하루를 수정해도 한 주 전체 상태를 반환했다. 여러 요청을 동시에 보내면 먼저 저장한 시점의 응답이 늦게 도착해 화면을 이전 상태로 되돌릴 수 있었다. 실제 응답 역전이 관찰된 것은 아니다.

### 해결

날짜순으로 한 건씩 저장해 응답 적용 순서를 보장하고 날짜별로 결과를 기록한다. 성공한 날짜는 초안에서 제거하고 재시도 가능한 실패만 남긴다.

### 개선 결과

두 번째 날짜에서 저장이 실패해도 첫 날짜의 결과는 유지되고 재시도 요청에는 두 번째 날짜만 포함된다.

### 검증

Playwright에서 두 번째 요청을 의도적으로 실패시킨 뒤 첫 날짜의 저장 상태와 재시도 요청을 확인했다. 모의 API를 사용해 실제 DB의 동시 쓰기는 검사하지 않았다.

### 관련 코드

- [useWeeklyOutfitDraft.ts](../apps/web/src/features/plan/hooks/useWeeklyOutfitDraft.ts)
- [plan.spec.ts](../tests/plan.spec.ts)

## 2026-12-16 — 체감 8°C에 니트와 두꺼운 외투를 입어도 카디건을 반복 추천함

### 문제

사용자 제보를 바탕으로 AI가 테스트 계정의 옷장으로 재현했다. 체감 8°C에서 상위 두 조합 모두 니트와 카디건에 코트 또는 다운 점퍼까지 포함했다.

### 원인

기존 규칙은 다른 옷으로 보온이 충분해도 중간에 입는 옷마다 1점을 더했다. 점수만 조정하면 외투를 번갈아 보여 주는 과정에서 보온 조건에 맞지 않는 조합이 다시 포함될 수 있었다.

### 해결

조합을 만들 때와 모델에 후보를 보낼 때 모두 상체 옷의 보온 합계를 기온별 목표 범위와 비교한다. 겸용 집업은 한 번만 계산하고 얇은 중간 옷도 후보에 남겨 필요한 조합까지 사라지지 않도록 했다.

### 개선 결과

같은 합성 옷장으로 체감 8°C에서 실제 추천을 비교하자 이전 버전은 니트·바지·카디건·코트를 골랐고 변경 후에는 니트·바지·코트를 골랐다.

### 검증

AI가 개발 계정 2개의 옷장을 11개 기온에서 검사했다. 8°C에서 계정별 첫 추천과 재추천 5회의 서버 1순위에 중간 옷과 외투가 함께 들어가지 않았다. 모의 API로 모델 입력을 확인했고, 12월 22일 사용자 승인 후 GPT-6 Luna로 변경 전후 한 번씩 비교했다. 실제 착용자의 체감은 측정하지 않았다.

### 관련 코드

- [outfit-warmth.ts](../apps/api/src/features/outfit/outfit-warmth.ts)
- [outfit-style-rules.ts](../apps/api/src/features/outfit/outfit-style-rules.ts)
- [today-outfit-recommendation.service.ts](../apps/api/src/features/outfit/today-outfit-recommendation.service.ts)
- [today-outfit-recommendation.service.test.ts](../apps/api/src/features/outfit/today-outfit-recommendation.service.test.ts)

## 2026-12-16 — AI 룩북 대기가 길어도 생성과 저장 중 어디서 지연됐는지 알 수 없음

### 문제

사용자가 룩북 생성 대기 시간이 길다고 제보했다. AI가 개발 계정의 작업 한 건을 확인한 결과 접수부터 생성 요청까지 0.88초, 요청부터 이미지 자산 등록까지 139.597초가 걸렸다.

### 원인

생성 응답을 받은 시각이 없어 모델의 응답 대기와 Cloudflare 업로드·자산 저장 시간을 나눌 수 없었다. 당시 지연의 주된 원인은 확인되지 않았다.

### 해결

대기·준비·생성·저장 시간을 따로 기록했다. 앱용 이미지는 세로 비율과 생성 품질 설정을 유지하고 해상도를 낮춰 JPEG로 요청한다. 앱을 종료해도 결과가 복구되도록 저장 후에만 완료 처리한다. 생성창을 닫아도 다른 화면에서 완료 알림으로 돌아올 수 있게 했다.

### 개선 결과

동일한 합성 입력으로 비교한 한 쌍에서 파일 크기는 약 96.4% 줄었고 생성 응답은 약 2초 빨랐다.

| 출력 설정 | 요청부터 응답까지 | 파일 크기 | 이미지 출력 토큰 |
| --- | ---: | ---: | ---: |
| 기존 PNG 1024×1536 | 26.251초 | 1,956,654B | 1,372 |
| 앱용 JPEG 768×1152 | 24.208초 | 70,819B | 1,108 |

### 검증

12월 22일 사용자 승인 후 AI가 같은 체형·옷·프롬프트로 GPT Image 2를 설정별 한 번씩 호출했다. 두 이미지 모두 재킷 아래로 긴 이너가 보였다. 별도로 생성한 두 장만으로 압축에 따른 화질 차이나 평균 속도 개선을 판단할 수 없다. 업로드와 저장이 빠진 측정이므로 기존 139.597초와 직접 비교할 수 없다.

모의 테스트로 요청 형식·구간별 로그·저장·복구를 확인했다. Playwright에서는 생성창을 닫고 옷장으로 이동한 뒤 완료 알림으로 결과를 열어도 생성 요청이 한 번만 전송됐다. 실제 기기 알림과 운영 환경의 전체 소요 시간은 확인하지 않았다.

### 관련 코드

- [preview-job.worker.ts](../apps/api/src/features/outfit/preview-job.worker.ts)
- [image.service.ts](../apps/api/src/features/image/image.service.ts)
- [outfit-preview.service.ts](../apps/api/src/features/outfit/outfit-preview.service.ts)
- [OutfitPreviewDialog.tsx](../apps/web/src/features/lookbook/components/OutfitPreviewDialog.tsx)
- [planner-preview-progress.spec.ts](../tests/planner-preview-progress.spec.ts)
