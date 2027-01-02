# 트러블슈팅

증상별로 사례를 찾을 수 있도록 목차는 기능별로 묶었다. 본문 날짜는 기존 기록을 따르며 검증 결과는 각 사례를 확인한 당시의 환경을 기준으로 한다. 사용자 제보와 AI 에이전트의 재현·코드 검토를 구분했다.

| 영역 | 증상 | 확인 근거 |
| --- | --- | --- |
| 웹 인증 | [다른 탭의 로그인 변경 후 이전 계정 화면이 남을 위험](#browser-session) | 로컬 HTTP·HTTPS·Chromium |
| 앱 인증 | [API 토큰이 WebView 저장소에도 복사됨](#webview-session) | 브리지 단위 검사·iOS 실행 확인 |
| AI 룩북 | [작업 접수 후 전달 누락과 중복 실행 위험](#preview-task-delivery) | Fastify·격리 MongoDB |
| API | [서버별로 요청 한도가 따로 적용될 위험](#request-limits) | 격리한 MongoDB·Fastify |
| 사용권 | [안내창을 한 번 열어도 내역 요청이 두 번 전송됨](#credit-history-subscription) | Playwright·모의 API |
| 사용권 | [채팅 재추천 순번만 바뀌어 같은 결과가 두 번 정산됨](#chat-recommendation-credit-key) | 개발 중 모의 저장소·모델 |
| 코디북 | [동시 저장으로 같은 조합이 두 번 등록됨](#duplicate-outfit) | 격리한 MongoDB |
| 플래너 | [새로고침하면 보고 있던 주가 바뀜](#planner-week) | Playwright·모의 API |
| 플래너 | [일부 실패 시 이미 저장한 날짜를 다시 전송할 위험](#weekly-partial-save) | Playwright·모의 API |
| 옷 등록 | [사진 분석 도중 서버가 종료됨](#cloud-run-memory) | Cloud Run 메모리 기록·로컬 측정 |
| 옷 등록 | [사진을 한 번 자르면 손잡이가 사라짐](#crop-handles) | Playwright 터치·마우스, 좌표 단위 검사 |
| 옷장·코디북 | [목록의 첫 사진이 늦게 표시됨](#catalog-images) | 로컬 HTTPS 재생·Chromium |
| AI 추천 | [코디를 전환할 때 카드가 들썩임](#chat-choice-motion) | 모의 GraphQL·Chromium |
| AI 추천 | [교체 취소 후 저장 대상이나 되돌리기 상태가 달라짐](#chat-replacement-state) | 개발 중 모의 GraphQL·Chromium |
| AI 추천 | [체감 8°C에 중간 옷을 과하게 추천함](#outfit-warmth) | 개발 계정·당시 실제 AI 호출 |
| AI 추천 | [정상 응답을 모델 전환 검사에서 실패로 판정](#model-contract) | 모의 검사·당시 실제 AI 호출 |
| AI 룩북 | [생성과 저장 중 어디서 지연됐는지 알 수 없음](#preview-duration) | 구간별 측정·출력 설정별 1회 비교 |
| AI 룩북 | [완료 알림에 변경 후 코디의 소품이 섞임](#preview-accessory-ids) | 개발 중 모의 GraphQL·Chromium |
| 공유 사진 | [iPhone 공유 메뉴에 앱이 보이지 않음](#share-menu) | 확장 설정·모의 응답·Swift 타입 검사 |
| 공유 사진 | [자르기를 닫은 뒤 본문 스크롤이 잠길 위험](#crop-scroll) | 모의 브리지·GraphQL |
| 공유 사진 | [수집함에서 옷장으로 복귀하지 못함](#inbox-navigation) | Playwright·모의 브리지 |
| 앱 시작 | [로그인 직후 시작 애니메이션이 멈춘 듯 보임](#startup-motion) | 시뮬레이터 미리보기 |
| iOS 빌드 | [공유 확장 복사 시 빌드 순환 오류](#share-extension-build) | Xcode 시뮬레이터 빌드 |
| iOS 빌드 | [다른 워크스페이스를 선택해 빌드 실패](#ios-workspace) | 시뮬레이터 설치·Metro |
| 웹 배포 | [단위 테스트가 실행 전에 종료됨](#unit-test-loader) | 로컬 Node·오프라인 번들 |
| CI | [웹 회귀 검사가 끝나기 전에 작업이 시간 초과됨](#regression-timeout) | GitHub Actions 실행 기록·Playwright 목록 비교 |

<a name="crop-handles"></a>

## 2026-12-26 — 옷 사진이 중앙에 맞춰진 뒤 자르기 손잡이가 사라짐

### 문제

옷 사진의 모서리를 당기고 잠시 기다리면 손잡이가 사라졌다. 다시 자르려면 ‘범위 다시 조정’을 눌러 원본 전체로 돌아가야 했다.

### 원인

손을 놓고 0.9초 뒤 미리보기로 바뀌면 편집 화면에서 손잡이 8개를 모두 제거했다. 손잡이만 계속 표시해도 문제가 남았다. 미리보기에서는 사진을 미는 방향과 반대로 원본의 선택 좌표를 옮겼고, 움직일 때마다 선택 영역을 화면에 맞췄다. 이 계산을 손잡이에도 적용하면 안으로 42px을 당겨도 화면의 선택 폭이 318px로 고정됐다.

### 해결

사진을 미는 동작과 경계를 조정하는 동작을 분리했다. 손잡이를 잡으면 그 순간 화면에 표시된 사진의 크기와 위치로 드래그 거리를 원본 좌표로 변환한다. 영역을 넓혀 손잡이가 화면 밖으로 나갈 때만 표시 배율과 위치를 보정한다.

### 개선 결과

사진이 중앙으로 이동하는 도중에도 같은 손잡이를 다시 잡을 수 있다. 여러 번 조정해도 원본을 유지하고 분석을 요청한 시점에만 마지막 범위를 이미지로 변환한다.

### 검증

수정 전 모바일 터치 테스트에서 첫 자르기 뒤 손잡이가 0개로 줄어드는 현상을 두 번 재현했다. 수정 후 Playwright Chromium에서 두 번 줄였다가 넓힌 영역과 모의 분석 요청의 PNG 크기가 일치했다. 데스크톱에서 이동 중인 옆 손잡이를 다시 잡을 때의 위치와 네 모서리 확장 시 화면 경계 계산도 확인했다. 실제 iPhone에서는 확인하지 않았다.

### 관련 코드

[편집 화면](../apps/web/src/features/closet/components/WardrobeCropCanvas.tsx) · [제스처 처리](../apps/web/src/features/closet/hooks/useWardrobeCropGesture.ts) · [좌표 계산](../apps/web/src/features/closet/utils/wardrobePhotoCrop.ts) · [좌표 테스트](../apps/web/tests/wardrobePhotoCrop.test.ts) · [등록 화면 테스트](../tests/registration.spec.ts)

<a name="cloud-run-memory"></a>

## 2026-11-28 — 옷 사진을 분석하다가 Cloud Run 메모리 한도를 넘어 등록이 중단됨

### 문제

사용자가 옷 등록 중 서버 메모리 문제를 제보했다. 약 125 KiB의 코트 사진을 로컬에서는 처리할 수 있었지만 앱에서는 등록 전에 분석이 중단됐다. [당시 기록](../README.md#옷-사진-분석-중-cloud-run-메모리-한도-초과)에 따르면 같은 시각 Cloud Run 컨테이너의 메모리 사용량이 한도 512 MiB를 넘어 628 MiB에 이르렀고 컨테이너가 종료됐다.

### 원인

옷을 분류할 때 서버가 배경 제거용 BEN2 모델도 메모리에 올렸다. 압축 파일이 작아도 디코딩한 이미지와 추론용 메모리가 필요했다. 반복 실행 후에도 모델이 메모리에 남았지만 메모리 누수 여부는 확인되지 않았다.

### 해결

옷장 표시용 사진을 만드는 단계에서 문제가 생겨도 등록을 마칠 수 있도록 분류와 배경 제거를 분리했다. 새 등록에서는 서버가 원본을 분류한다. 사용자가 배경 제거를 선택하면 지원되는 iOS 17 이상 기기에서 Apple Vision으로 처리한다. 원본은 항상 저장하고 편집한 사진은 표시용으로 따로 연결한다. 이전 클라이언트를 위한 서버 배경 제거 경로는 유지했다.

### 개선 결과

배경 제거를 지원하지 않거나 처리에 실패해도 원본으로 등록할 수 있다. 서버에서 룩북을 만들 때는 원본을 우선 사용하고 원본이 없는 이전 등록분에는 표시용 사진을 사용한다.

### 검증

당시 Mac에서 같은 사진의 배경을 세 번 제거했을 때 API 프로세스의 메모리 사용량은 실행 전 약 240 MiB, 첫 실행 후 약 2.9 GiB, 두 번째와 세 번째 실행 후 약 4.9 GiB였다. 이 값으로 Cloud Run의 필요 용량을 산정할 수는 없다. Mac에서 Vision으로 같은 사진을 처리해 1000×1200 투명 PNG를 생성했다.

원본만 저장하는 경우, 편집본을 함께 저장하는 경우, 배경 제거 실패 후 원본으로 등록하는 경우를 자동 검사했다. 12월 5일 재검증에서 옷장·분류 32건, 브리지 12건, 룩북·워커·AI 통신 44건이 통과했다. 실제 iPhone의 처리 결과와 변경 후 Cloud Run 메모리 사용량은 측정하지 않았다.

### 관련 코드

- [backgroundRemover.ts](../apps/api/src/features/classification/backgroundRemover.ts)
- [classification.service.ts](../apps/api/src/features/classification/classification.service.ts)
- [classifyClothing.ts](../apps/web/src/features/closet/api/classifyClothing.ts)
- [WardrobeCutoutProcessor.swift](../apps/native/modules/wardrobe-cutout/ios/WardrobeCutoutProcessor.swift)
- [useWardrobePhotoCutout.ts](../apps/web/src/features/closet/hooks/useWardrobePhotoCutout.ts)
- [saveWardrobeItem.ts](../apps/web/src/features/closet/api/saveWardrobeItem.ts)
- [outfit-preview.service.ts](../apps/api/src/features/outfit/outfit-preview.service.ts)
- 관련 커밋 [`f369a2f`](https://github.com/MyeongwuKim/closet/commit/f369a2fddd3e3fee6a835ad4ead13f313555578e)
- [wardrobe.service.test.ts](../apps/api/src/features/wardrobe/wardrobe.service.test.ts)
- [registration.spec.ts](../tests/registration.spec.ts)

<a name="share-extension-build"></a>

## 2026-12-05 — 공유 확장을 포함하면 iOS 앱 빌드가 실패함

### 문제

공유 확장만 컴파일하면 성공했지만 앱에 포함해 시뮬레이터용 Debug 빌드를 실행하면 Xcode가 `Cycle inside closet` 오류로 중단됐다.

### 원인

앱에 공유 확장을 복사하는 단계가 광고 설정 스크립트 뒤에 있었다. 광고 설정은 앱의 설정 파일 처리가 끝나기를 기다렸고, 설정 파일 처리는 다시 공유 확장 복사를 기다렸다.

### 해결

프로젝트 생성 플러그인에서 공유 확장을 복사하는 단계만 광고 설정 앞으로 옮겼다. Expo가 프로젝트를 다시 생성해도 이 순서를 유지하도록 했다.

### 개선 결과

빌드 단계의 순환 의존성이 사라졌고 빌드된 앱의 `PlugIns` 폴더에 공유 확장이 포함됐다.

### 검증

당시 플랫폼 구성 테스트 4건이 통과했다. 로컬에서 prebuild와 `pod install` 후 시뮬레이터용 `wearroomL` 빌드에 성공했다. 서명을 끈 빌드여서 실기기의 공유 메뉴와 App Group 권한은 확인하지 않았다.

### 관련 코드

- [with-wardrobe-share.cjs](../apps/native/plugins/with-wardrobe-share.cjs)
- [platform-config.test.cjs](../apps/native/modules/wardrobe-share/tests/platform-config.test.cjs)

<a name="crop-scroll"></a>

## 2026-12-05 — 공유 사진 자르기를 닫아도 본문 스크롤이 잠길 수 있음

### 문제

코드 검토 중 사진 분석을 시작하면서 공유 수집함과 자르기 화면을 함께 닫으면 본문 스크롤이 잠긴 채로 남을 수 있는 조건을 확인했다.

### 원인

두 화면이 열릴 때 각각 본문의 스크롤 상태를 저장했다. 수집함이 먼저 잠금을 풀어도 자르기 화면이 뒤늦게 닫히면서 수집함이 잠가 둔 값인 `hidden`을 다시 적용할 수 있었다.

### 해결

수집함에서 자르기 화면을 열면 수집함만 스크롤을 잠그고 복원한다. 자르기 화면을 단독으로 열면 해당 화면에서 직접 잠금과 복원을 처리한다.

### 개선 결과

자르기만 취소하면 수집함의 스크롤 잠금이 유지되고 수집함까지 닫으면 본문이 원래 상태로 돌아온다.

### 검증

모의 GraphQL과 브리지로 분석·저장 완료, 자르기 취소 후 복귀, 단독 자르기를 검사해 통과했다. 수정 전의 잠금 복원 순서와 실기기 동작은 별도로 재현하지 않았다.

### 관련 코드

- [WardrobePhotoCropDialog.tsx](../apps/web/src/features/closet/components/WardrobePhotoCropDialog.tsx)
- [SharedWardrobePhotoInboxPage.tsx](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)
- [wardrobe-share-intake.spec.ts](../tests/wardrobe-share-intake.spec.ts)
- [registration.spec.ts](../tests/registration.spec.ts)

<a name="share-menu"></a>

## 2026-12-05 — 아이폰 웹 이미지 공유 메뉴에서 웨어룸이 보이지 않음

### 문제

사용자는 iPhone 사진 앱의 공유 메뉴에는 웨어룸이 보이지만 웹 이미지를 길게 눌러 공유할 때는 보이지 않는다고 제보했다.

### 원인

기존 공유 확장은 이미지 형식만 선언했다. 웹에서 URL만 전달하거나 여러 형식을 함께 제공하면 확장이 활성화되지 않을 수 있었다. 제보에 나온 페이지가 실제로 전달한 형식은 확인하지 못했다.

### 해결

공유 확장의 활성화 규칙을 버전 2로 바꾸고 웹 URL 한 개를 허용했다. 이미지 파일을 우선 사용하고 파일이 없을 때만 기기에서 HTTPS 주소를 조회한다. 인증 정보와 쿠키를 보내지 않고 응답 크기·형식과 대기 시간을 제한한다.

### 개선 결과

이미지 주소만 전달해도 사진을 받을 수 있다. 이미지와 URL이 함께 오면 한 번만 수집하며 HTML 상품 페이지는 거부한다.

### 검증

구성 테스트 5건과 시뮬레이터 SDK의 Swift 타입 검사가 통과했다. 모의 URLSession에서 이미지, HTML, 요청 실패, 크기 초과, 빈 응답 처리를 확인했다. 실제 iPhone의 Safari에서 메뉴가 노출되고 사진이 저장되는지는 확인하지 못했다.

### 관련 코드

- [with-wardrobe-share.cjs](../apps/native/plugins/with-wardrobe-share.cjs)
- [WardrobeShareViewController.swift](../apps/native/modules/wardrobe-share/ios-extension/WardrobeShareViewController.swift)
- [web-image-download.test.swift](../apps/native/modules/wardrobe-share/tests/web-image-download.test.swift)
- [platform-config.test.cjs](../apps/native/modules/wardrobe-share/tests/platform-config.test.cjs)

<a name="inbox-navigation"></a>

## 2026-12-08 — 공유 수집함을 닫거나 분석을 시작해도 옷장으로 돌아가지 않음

### 문제

사용자는 외부 URL로 담은 사진을 수집함에서 열었을 때 뒤로가기가 작동하지 않고 분석을 시작해도 자르기 화면이 남는다고 제보했다.

### 원인

수집함을 닫거나 분석을 접수하면 브라우저의 이전 방문 기록으로 돌아갔다. 기록 이동이 전달되지 않는 조건을 모의 환경에서 재현했을 때 분석 요청은 전송됐지만 화면 주소는 수집함에 머물렀다.

### 해결

앱의 WebView에서는 현재 기록을 검색어와 계절 조건이 담긴 옷장 주소로 교체한다. 일반 브라우저에서는 옷장에서 수집함으로 들어온 경우 기존처럼 이전 기록으로 돌아간다.

### 개선 결과

이전 방문 기록을 이용할 수 없어도 수집함이 닫히고 옷장에서 분석 결과를 확인할 수 있다.

### 검증

수정 전 회귀 테스트 2건이 실패했다. 수정 후 모의 브리지와 GraphQL을 사용한 Playwright 검사 24건, 웹 타입 검사와 ESLint가 통과했다. 실제 iOS에서 기록 이동이 전달되지 않은 원인은 확인되지 않았다.

### 관련 코드

- [SharedWardrobePhotoInboxPage.tsx](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)
- [wardrobe-share-intake.spec.ts](../tests/wardrobe-share-intake.spec.ts)

<a name="model-contract"></a>

## 2026-12-08 — 추천 API가 정상 응답해도 모델 전환 검사가 실패함

### 문제

GPT-5 mini 종료에 대비해 사용자와 GPT-6 Luna를 먼저 검증하기로 했다. 오늘 코디 추천 요청은 HTTP 200으로 응답했고 모델이 유효한 후보를 골랐지만 실제 API를 호출한 검사는 실패했다.

### 원인

검사 코드는 모델이 설명까지 작성하던 시기의 응답 형식을 기대했다. 검사 당시에는 모델이 후보 번호만 선택하고 서버가 설명을 작성했다. 색감 명칭도 검사가 찾던 설명에서 제목으로 옮겨져 있었다.

### 해결

모델의 후보 선택과 서버가 만든 제목·설명을 각각 검사하도록 바꾸고 푸시 설정 조회는 메모리 대역으로 대체했다. 분류·사이즈표·추천의 기본 모델을 `gpt-6-luna`, 추론 강도를 `low`로 정했다. 추천 결과와 사용권의 재사용 여부를 판단하는 키에도 모델 설정을 포함했다.

### 개선 결과

실제 응답 구조에 맞춰 모델 전환을 검증할 수 있게 됐다. 기존 기록은 보존하고 모델 설정이 달라진 요청은 이전 요청과 구분한다.

### 검증

당시 모의·단위 테스트 104건과 API 및 실제 AI 검사 코드의 타입 검사가 통과했다. 사용자 승인 후 합성 티셔츠 분류, 사이즈표 분석, 오늘 코디·스타일 추천 요청도 성공했다. 모델 간 정확도는 비교하지 않았다. 당시 개발 서버 상태 조회에는 이전 모델이 표시돼 배포 반영 여부는 확인하지 못했다.

### 관련 코드

- [openai-model.ts](../apps/api/src/lib/ai/openai-model.ts)
- [fixture.ts](../tests/ai-api/fixture.ts)
- [color-recommendations.api.spec.ts](../tests/ai-api/color-recommendations.api.spec.ts)

<a name="ios-workspace"></a>

## 2026-12-08 — 로컬 iOS 앱 실행 시 다른 워크스페이스를 선택해 빌드가 실패함

### 문제

사용자가 `expo run:ios`를 실행하면 시뮬레이터에 앱을 설치하기 전에 빌드가 종료 코드 65로 실패했다.

### 원인

Expo가 별도 개발 프로젝트를 가리키는 `ios/웨어룸(T).xcworkspace`에서 존재하지 않는 `closet` 스킴을 찾았다. 로컬 Debug 앱에 필요한 스킴은 `wearroomL`이었다.

### 해결

로컬 시뮬레이터 전용 명령 `pnpm native:ios:simulator`를 추가했다. 기존 환경 선택 절차를 재사용해 빌드 동안 다른 워크스페이스를 임시 보관하고 작업이 끝나면 복원한다.

### 개선 결과

로컬 시뮬레이터용 앱을 빌드하고 설치한 뒤에도 개발용 워크스페이스를 계속 사용할 수 있다. 이미 설치한 앱에 연결할 때는 기존의 `pnpm native:ios:local`을 사용한다.

### 검증

iPhone 16 Pro 시뮬레이터에서 프로젝트 생성, Debug 빌드, 설치와 Metro 번들 실행을 확인했다. 개발용 Xcode 워크스페이스도 복원됐다. 실기기 설치는 확인하지 않았다.

### 관련 코드

- [루트 package.json](../package.json)
- [네이티브 package.json](../apps/native/package.json)
- [run-ios.mjs](../apps/native/scripts/run-ios.mjs)
- [rename-ios-project.mjs](../apps/native/scripts/rename-ios-project.mjs)

<a name="startup-motion"></a>

## 2026-12-08 — 로그인 후 시작 애니메이션이 중간에 멈춘 것처럼 보임

### 문제

사용자는 로그인 직후 문이 열리기 시작했다가 준비 안내 화면에서 오래 멈춘 것처럼 보인다고 제보했다.

### 원인

번들을 다운로드하지 않는 일반 실행에서도 갈색 영역이 92%까지 확장됐다. 앱은 WebView의 첫 화면이 준비될 때까지 그 상태를 유지했다. 준비 시간이 길어지면 문이 열리다 멈춘 것처럼 보였다.

### 해결

일반 실행과 로그인 직후에는 작은 활동 표시만 보여 준다. 첫 화면 준비 신호를 받으면 색상 반전과 문 열림을 연달아 실행한다. 번들을 다운로드할 때만 실제 진행 단계에 맞춰 갈색 영역을 넓힌다.

### 개선 결과

첫 화면을 기다리는 동안 문은 닫힌 상태를 유지한다. 화면을 표시하는 조건과 권한 요청 시점은 유지했다.

### 검증

iPhone 16 Pro 시뮬레이터의 컴포넌트 미리보기에서 권한 안내, 인위적으로 지연한 준비 상태와 완료 후 전환을 확인했다. 시작 화면·권한 테스트 8건, 번들·복구 테스트 20건과 네이티브 타입 검사가 통과했다. 로그인 소요 시간은 측정하지 않았다.

### 관련 코드

- [NativeWebViewLoading.tsx](../apps/native/src/components/native-webview/NativeWebViewLoading.tsx)
- [WardrobeProgressHero.tsx](../apps/native/src/components/wardrobe/WardrobeProgressHero.tsx)
- [wardrobe-splash-layout.test.mjs](../apps/native/scripts/wardrobe-splash-layout.test.mjs)
- [initial-permission.test.mjs](../apps/native/scripts/initial-permission.test.mjs)
- [webViewReadyRecovery.test.cjs](../apps/native/tests/webViewReadyRecovery.test.cjs)

<a name="catalog-images"></a>

## 2026-12-08 — 옷장과 코디북을 열면 첫 화면 사진이 늦게 표시됨

### 문제

사용자가 목록의 첫 사진이 늦게 뜬다고 제보했다. 모바일 브라우저에서 데이터 응답을 250ms, 이미지 응답을 1,200ms 지연시키자 첫 페이지의 사진 20장을 화면 밖까지 모두 요청했다.

### 원인

브라우저의 기본 지연 로딩만으로는 화면 밖의 요청을 충분히 줄이지 못했다. 작은 카드에도 최대 1366×768 이미지를 내려받아 첫 화면에 필요한 사진과 나머지 사진이 대역폭을 나눠 썼다.

### 해결

목록에서 하나의 `IntersectionObserver`로 카드 위치를 관찰한다. 화면 위아래 160px 이내에 들어온 사진부터 요청하고 화면에 보이는 사진에 우선순위를 준다. 카드 영역은 미리 확보한다.

Cloudflare의 공개 이미지에는 최대 400×400 썸네일을 사용하고 로딩이 실패하면 기존 주소로 재시도한다. 서명 URL과 외부 이미지, 상세·화보 화면의 사진 주소는 유지했다.

### 개선 결과

당시 로컬 측정에서 캐시가 없는 첫 진입 시 첫 화면 사진이 모두 표시되기까지 걸린 시간의 중앙값은 옷장에서 68.7%, 코디북에서 66.7% 줄었다. 전체 사진은 첫 화면에 보이는 옷장 6장, 코디북 4장을 가리킨다.

| 화면 | 첫 진입 첫 사진 | 첫 진입 전체 사진 | 캐시 재진입 첫 사진 | 캐시 재진입 전체 사진 |
| --- | ---: | ---: | ---: | ---: |
| 옷장 | 1,885 → 1,236ms (34.4% 감소) | 5,189 → 1,623ms (68.7% 감소) | 13.4 → 20.2ms | 19.4 → 36.3ms |
| 코디북 | 2,598 → 1,400ms (46.1% 감소) | 4,964 → 1,653ms (66.7% 감소) | 11.5 → 32.7ms | 17.7 → 49.0ms |

20장의 응답 본문 합계는 1,171,206B에서 345,537B로 줄었다. 초기 요청은 옷장 18개에서 6개, 코디북 14개에서 6개로 줄었다. 캐시 재진입 시에는 두 버전 모두 추가 다운로드가 없었지만 전체 사진 표시가 옷장 16.9ms, 코디북 31.3ms 늦어졌다. 이 지연의 원인은 분리해 측정하지 않았다.

### 검증

사용자 승인 후 실제 Cloudflare 응답을 로컬 HTTPS 서버에서 재생했다. Playwright Chromium의 390×844 화면에서 다운로드 1.5Mbps, 업로드 750Kbps, 지연 80ms로 고정했다. 각 화면에서 탭 선택부터 이미지 표시까지 변경 전후 5회씩 측정했다. 실기기와 운영망에서의 개선율은 확인하지 않았다.

별도 모의 응답 검사에서는 옷장·AI 코디북·아이템 코디북 모두 최초 요청이 20개에서 6개로 줄었다. 당시 스크롤·실패 복구·배치·페이지 조회 등 E2E 9개, URL 변환 단위 테스트 2개, 웹 타입 검사와 변경 파일 lint가 통과했다.

### 관련 코드

- [목록 이미지 로딩](../apps/web/src/components/CatalogImage.tsx) · [썸네일 주소 변환](../apps/web/src/lib/catalogImageUrl.ts)
- [목록 화면 검사](../tests/catalog-images.spec.ts) · [URL 변환 검사](../apps/web/tests/catalogImageUrl.test.ts)
- 관련 커밋 [`9c179bc`](https://github.com/MyeongwuKim/closet/commit/9c179bc1e1719ed9db74ac0901960d6aaa2d6316)

<a name="unit-test-loader"></a>

## 2026-12-09 — 웹 번들 발행 전 단위 테스트 두 개가 실행되기도 전에 실패함

### 문제

개발용 R2 발행 CI 실행 `48079710353`에서 두 테스트 파일을 불러오지 못해 검사가 중단됐다. 로컬에서도 `pnpm test:unit:web`으로 같은 오류를 재현했다.

### 원인

한 파일에서는 목록 사진 컴포넌트가 가져오는 CSS를 Node가 읽지 못했다. 다른 파일에서는 최근 착용 설정에서 이미 삭제한 저장 훅을 가져오고 있었다.

### 해결

웹 단위 검사에만 Node 로더를 등록했다. 모듈 경로는 기본 로더가 확인하고 실제로 존재하는 CSS 파일만 빈 모듈로 처리한다. 삭제한 훅을 가져오는 코드와 해당 훅 전용 검사도 제거했다.

### 개선 결과

두 테스트 파일을 다시 실행할 수 있게 됐고, 프로필·알림 저장 중 세션이 바뀌는 경우를 다룬 검사 15개는 유지됐다. 잘못된 파일 경로는 여전히 검사에서 드러난다. 브라우저와 Vite 빌드의 CSS 처리는 그대로다.

### 검증

당시 로컬 Node 24에서 웹 단위 테스트 217개, 발행 스크립트 검사 21개, 네이티브 번들 검사 20개, 오프라인 E2E 1개가 통과했다. 공용·네이티브 타입 검사와 웹 번들 빌드도 성공했다. 당시 원격 CI 재실행과 실제 발행은 확인하지 않았다.

### 관련 코드

- [웹 단위 검사 명령](../package.json) · [테스트용 CSS 로더](../scripts/web-unit-css.mjs)
- [코디 완료 동작 검사](../apps/web/tests/outfitCompletionActions.test.ts) · [저장 중 세션 변경 검사](../apps/web/tests/profileMutationSession.test.ts)
- 관련 커밋 [`86c47e2`](https://github.com/MyeongwuKim/closet/commit/86c47e225c855c25947e98cc2a921762bfa38c9d)

<a name="weekly-partial-save"></a>

## 2026-12-12 — 주간 코디 저장이 일부 실패하면 성공한 날짜까지 다시 보낼 수 있음

### 문제

사용자가 선택한 주간 일괄 저장 방식에서는 여러 날짜를 한 번에 편집하지만 서버에는 하루씩 저장한다. 구현을 검토하면서 일부 요청만 실패했을 때 이미 저장한 날짜까지 다시 보내거나 화면에서 성공한 변경을 잃을 가능성을 확인했다.

### 원인

하루의 코디를 수정해도 API는 해당 주 전체를 반환한다. 요청을 병렬로 보내면 먼저 저장한 시점의 응답이 나중에 도착해 최신 주간 상태를 덮어쓸 수 있다. 또 저장 결과를 주 단위로만 관리하면 재시도할 날짜를 구분할 수 없다. 실제 운영에서 응답 순서가 뒤바뀐 사례는 확인되지 않았다.

### 해결

날짜순으로 한 건씩 저장하고 응답을 처리한 뒤 다음 요청을 보낸다. 각 날짜의 성공과 실패를 따로 기록한다. 저장에 성공했거나 착용 완료로 수정할 수 없는 날짜는 초안에서 빼고 재시도할 수 있는 날짜만 남긴다.

### 개선 결과

두 번째 날짜에서 저장이 실패해도 첫 날짜의 변경은 화면에 유지된다. 사용자가 다시 저장하면 두 번째 날짜만 전송된다.

### 검증

당시 Playwright에서 모의 API의 두 번째 저장 요청을 의도적으로 실패시켰다. 첫 날짜의 저장 상태와 재시도 시 전송한 날짜를 확인했다. 실제 DB에 여러 요청이 동시에 쓰이는 상황은 검사하지 않았다.

### 관련 코드

- [주간 초안 저장과 재시도](../apps/web/src/features/plan/hooks/useWeeklyOutfitDraft.ts) · [날짜별 부분 실패 검사](../tests/plan.spec.ts)
- 관련 커밋 [`2ba7ee0`](https://github.com/MyeongwuKim/closet/commit/2ba7ee08ea55b02e2b97be0f9a89577065adeb96)

<a name="outfit-warmth"></a>

## 2026-12-16 — 체감 8°C에 니트와 두꺼운 외투를 입어도 카디건을 반복 추천함

### 문제

사용자 제보를 바탕으로 테스트 계정의 옷장으로 재현했다. 체감 8°C에서 상위 두 조합 모두 니트와 카디건 위에 코트 또는 다운 점퍼까지 입도록 추천했다.

### 원인

기존 규칙은 다른 옷으로 보온이 충분해도 중간에 입는 옷마다 1점을 더했다. 이 점수만 조정하면 외투를 번갈아 보여 주는 단계에서 보온 조건에 맞지 않는 조합이 다시 후보에 들어올 수 있었다.

### 해결

조합을 만들 때와 모델에 보낼 후보를 고를 때 모두 상체에 입는 옷의 보온 점수 합계를 기온별 목표 범위와 비교한다. 중간 옷과 외투를 겸하는 집업은 한 번만 계산한다. 보온이 더 필요한 경우를 위해 얇은 중간 옷은 후보로 유지한다.

### 개선 결과

체감 8°C에서 같은 합성 옷장으로 실제 모델의 추천을 비교했다. 이전 버전은 니트·바지·카디건·코트를 골랐고 변경 후에는 니트·바지·코트를 골랐다.

### 검증

당시 개발 계정 2개의 옷장을 11개 기온에서 검사했다. 체감 8°C에서는 계정별 첫 추천과 재추천 5회 모두 서버의 1순위 조합에 중간 옷과 외투가 함께 들어가지 않았다. 모의 API로 모델 입력도 확인했다.

12월 22일 사용자 승인 후 GPT-6 Luna로 변경 전후 한 번씩 비교했다. 실제 착용자가 느낀 온도는 측정하지 않았다.

### 관련 코드

- [보온 점수](../apps/api/src/features/outfit/outfit-warmth.ts) · [조합 규칙](../apps/api/src/features/outfit/outfit-style-rules.ts) · [모델 후보 선택](../apps/api/src/features/outfit/today-outfit-recommendation.service.ts)
- [기온 경계와 겹쳐 입기 검사](../apps/api/src/features/outfit/outfit-warmth.test.ts) · [체감 8°C 후보 회귀 검사](../apps/api/src/features/outfit/today-outfit-recommendation.service.test.ts)
- 관련 커밋 [`4427c07`](https://github.com/MyeongwuKim/closet/commit/4427c072eb1c2d088eef37e56e1c2709154d2524)

<a name="preview-duration"></a>

## 2026-12-16 — AI 룩북 대기가 길어도 생성과 저장 중 어디서 지연됐는지 알 수 없음

### 문제

사용자가 룩북 생성 대기 시간이 길다고 제보했다. 개발 계정의 작업 한 건에서 접수부터 생성 요청까지 0.88초, 요청부터 이미지 자산 등록까지 139.597초가 걸렸다.

### 원인

생성 응답을 받은 시각을 기록하지 않아 모델 응답을 기다린 시간과 Cloudflare 업로드·자산 저장에 걸린 시간을 분리할 수 없었다. 해당 작업에서 어느 구간이 가장 오래 걸렸는지는 확인하지 못했다.

### 해결

작업을 대기·준비·생성·저장으로 나눠 시간을 기록했다. 앱용 이미지는 세로 비율과 생성 품질 설정을 유지하면서 해상도를 낮추고 JPEG로 요청한다. 앱을 종료한 뒤에도 결과를 열 수 있도록 저장이 끝나야 작업을 완료 처리한다. 생성창을 닫고 다른 화면으로 이동한 사용자는 완료 알림으로 결과를 다시 열 수 있다.

### 개선 결과

같은 합성 입력으로 출력 설정별 한 번씩 비교한 결과, 앱용 JPEG의 파일 크기는 약 96.4% 작았고 생성 응답은 약 2초 빨랐다.

| 출력 설정 | 요청부터 응답까지 | 파일 크기 | 이미지 출력 토큰 |
| --- | ---: | ---: | ---: |
| 기존 PNG 1024×1536 | 26.251초 | 1,956,654B | 1,372 |
| 앱용 JPEG 768×1152 | 24.208초 | 70,819B | 1,108 |

### 검증

12월 22일 사용자 승인 후 같은 체형·옷·프롬프트로 GPT Image 2를 설정별 한 번씩 호출했다. 두 이미지 모두 재킷 아래로 긴 이너가 보였다. 별도로 생성한 두 장만으로 압축에 따른 화질 차이나 평균 속도 개선을 판단할 수 없다. 이 측정은 업로드와 저장을 제외했으므로 앞서 관찰한 139.597초와 직접 비교할 수 없다.

모의 테스트로 요청 형식·구간별 로그·저장·복구를 확인했다. Playwright에서는 생성창을 닫고 옷장으로 이동한 뒤 완료 알림으로 결과를 열어도 생성 요청이 한 번만 전송됐다. 실제 기기 알림과 운영 환경의 전체 소요 시간은 확인하지 않았다.

### 관련 코드

- [생성 요청과 출력 형식](../apps/api/src/features/outfit/outfit-preview.service.ts) · [작업 실행과 완료 처리](../apps/api/src/features/outfit/preview-job.worker.ts) · [이미지 저장](../apps/api/src/features/image/image.service.ts)
- [생성 화면](../apps/web/src/features/lookbook/components/OutfitPreviewDialog.tsx) · [화면 이동 후 결과 확인](../tests/planner-preview-progress.spec.ts)
- [출력 형식 검사](../apps/api/src/features/outfit/outfit-preview.service.test.ts) · [저장과 복구 검사](../apps/api/src/features/outfit/preview-job.worker.test.ts)
- 관련 커밋 [`4427c07`](https://github.com/MyeongwuKim/closet/commit/4427c072eb1c2d088eef37e56e1c2709154d2524)

<a name="duplicate-outfit"></a>

## 2026-12-25 — 코디북 동시 저장 때 중복 검사가 두 요청을 모두 통과시킴

### 문제

격리한 MongoDB에서 한 사용자가 같은 옷 조합을 동시에 저장하면 코디북에 두 건이 남았다. 순차 요청에서는 두 번째 요청이 중복으로 거절됐다.

### 원인

두 요청이 모두 서비스의 사전 조회를 통과할 수 있었다. 저장 트랜잭션은 옷 참조를 잠갔지만 쓰기 충돌로 재시도할 때 트랜잭션 밖의 중복 검사는 다시 실행하지 않았다.

### 해결

코디북 생성과 수정은 기존 옷 참조 잠금을 얻은 뒤 같은 트랜잭션에서 해당 사용자의 옷 ID 조합을 다시 확인한다. 순서와 이름이 달라도 같은 조합이면 기존 오류 코드로 거절한다. 수정 대상 자신과 날짜 전용 코디는 비교에서 제외한다.

### 개선 결과

동시 생성 요청 중 하나만 저장되고 나머지는 `DUPLICATE_OUTFIT`을 받았다. 같은 옷을 날짜별로 저장하고 코디북으로 복사할 때는 기존 코디북 항목을 재사용했다.

### 검증

두 요청이 모두 사전 검사를 마친 뒤 저장을 시작하도록 맞췄다. 수정 전에는 코디북에 두 건이 남아 실패했고 수정 후 격리 DB에서 8회 연속 통과했다. 같은 조합으로 본인 코디 수정과 날짜 전용 복사본 보존도 확인했다. 운영 데이터는 변경하지 않았다.

### 관련 코드

- [코디 저장 트랜잭션](../apps/api/src/features/outfit/outfit.repository.ts)
- [동시 저장 통합 테스트](../apps/api/src/features/outfit/outfit-duplicate.integration.test.ts)
- [원피스 조합의 중복 거절과 수정 검사](../apps/api/src/features/outfit/outfit-image-replacement.test.ts)

<a name="planner-week"></a>

## 2026-12-25 — 주간 플래너를 새로고침하면 선택한 주가 초기화됨

### 문제

2027년 2월 8일부터 14일까지의 코디를 보다가 새로고침하면 2026년 12월 21일부터 27일까지의 주가 표시됐다.

### 원인

주간 보기는 선택한 주를 메모리에만 저장했다. 주소에는 보기 종류만 남아 새로고침 후 스토어가 초기화되면 선택했던 주를 복원할 수 없었다.

### 해결

주를 옮길 때마다 해당 주의 월요일을 URL의 `date`에 기록했다. 화면을 그리기 전에 URL에 맞춰 주간 보기의 상태를 설정하고 해당 주의 조회 결과를 반영한다. 날짜 상세로 이동할 때도 복귀 주소에 쿼리를 포함했다.

### 개선 결과

새로고침 후에는 마지막으로 보던 주가 유지되고, 뒤로 가기를 누르면 이전에 보던 주가 열린다.

### 검증

모의 API를 사용한 Playwright 테스트에서 2027년 2월 9일을 주간 보기로 열고 다음 주로 이동했다. 새로고침 후 2월 15일, 뒤로 가기와 날짜 상세 복귀 후 2월 8일이 첫날로 표시되는지 확인했다. 브라우저 시간대를 로스앤젤레스로 설정하고 달력에 없는 날짜와 잘못된 월을 열면 한국 날짜 기준으로 복구되는지도 확인했다.

### 관련 코드

- [주간 보기와 URL 동기화](../apps/web/src/features/plan/pages/PlanPage.tsx)
- [플래너 날짜 이동 테스트](../tests/plan-date-navigation.spec.ts)

<a name="webview-session"></a>

## 2026-12-26 — 앱 인증 토큰이 WebView의 웹 저장소에도 복사됨

### 문제

네이티브 앱은 이미 SecureStore의 토큰으로 API를 호출하지만 WebView 시작 시 같은 토큰을 웹 저장소에도 복사했다. 웹 화면은 로그인 여부 확인과 계정 전환 전후의 요청 구분에 이 값을 사용했다.

### 원인

일반 브라우저와 앱이 같은 저장소 키를 공유했다. 브라우저는 API 인증에 사용할 값이 필요하지만 앱은 브리지가 전송을 담당하므로 웹 화면에서 토큰 원문을 계속 보관할 필요가 없었다.

### 해결

앱은 로그인 세션별 임의 식별자를 기존 웹 저장소 키에 기록한다. 문서를 다시 불러오면 같은 식별자를 사용하고 세션 변경 시 새 문서를 연다. 이전 문서에서 시작한 요청은 새 문서에 응답하지 않는다. 앱 브리지가 준비되지 않았을 때는 웹 요청에 식별자를 넣지 않고 연결 오류를 반환한다.

### 개선 결과

새 앱에서는 WebView를 시작할 때 토큰 원문을 주입하지 않고도 웹의 로그인 확인과 계정 전환 검사를 유지한다. 일반 브라우저의 쿠키 전환은 다음 사례에서 다룬다.

### 검증

네이티브 정책 테스트에서 신뢰하는 문서에만 식별자가 기록되는지 확인했다. 웹 단위 테스트에서는 브리지가 없을 때 HTTP 요청이 발생하지 않는지 확인했다. 12월 26일 iPhone 16 Pro 시뮬레이터에서 로컬 Release 빌드를 설치하고 로그인 화면이 열리는 것까지 확인했다. 실기기에서 로그인한 뒤의 WebView 동작은 확인하지 못했다.

### 관련 코드

- [WebView 세션 주입](../apps/native/src/webview/bridge/webViewPolicy.ts)
- [웹 전송 처리](../apps/web/src/lib/graphql.ts)
- [네이티브 정책 검사](../apps/native/scripts/webview-policy.test.mjs)
- [웹 세션 검사](../apps/web/tests/nativeSessionSecurity.test.ts)

<a name="browser-session"></a>

## 2026-12-26 — 브라우저 탭 간 계정 변경으로 이전 화면과 요청 계정이 달라질 수 있음

### 문제

기존 웹은 새로고침 뒤에도 로그인하기 위해 API 토큰을 localStorage에 저장했다. 코드 검토에서 같은 출처의 스크립트가 토큰을 읽을 수 있고 다른 탭의 계정이 바뀐 뒤에도 이전 화면이 남을 수 있음을 확인했다. 실제 정보 유출이 확인된 사례는 아니다.

### 원인

브라우저 탭은 저장소를 공유하지만 화면과 조회 캐시는 각각 관리한다. 요청할 때마다 저장소에서 인증 정보를 새로 읽으면 이전 화면의 입력을 다른 계정으로 보낼 수 있다. 쿠키를 사용해도 같은 계정인지 확인하려면 화면을 열 때의 세션을 구분할 값이 필요하다.

### 해결

서버는 허용된 웹 출처의 JSON 요청에서 세션 식별자와 HttpOnly 쿠키를 함께 확인한다. 브라우저는 로그인 직후 쿠키와 식별자로 본인 조회에 성공한 뒤 식별자를 저장한다. 이전 토큰도 이 절차로 이관한다. Web Locks를 지원하는 브라우저에서는 쿠키를 바꾸는 작업을 탭 간에 직렬화한다.

### 개선 결과

웹 저장소에는 단독으로 인증할 수 없는 식별자만 남는다. 탭을 열 때와 식별자가 다르면 요청을 중단하고 이전 화면을 닫는다. 앱의 기존 Bearer 인증과 서버 세션의 만료 시각은 유지한다.

### 검증

로컬 Fastify와 Chromium에서 HTTP와 웹·API 사이트를 분리한 HTTPS로 각각 신규 로그인, 새로고침, 로그아웃, 이전 토큰의 단일 탭 및 두 탭 동시 이관을 확인했다. 계정과 세션은 메모리 저장소를 사용했다. 별도의 모의 API 검사에서는 두 탭 사이의 계정 전환과 늦게 도착한 로그아웃 응답을 확인했다. Web Locks를 지원하지 않는 환경의 동시 요청 순서는 검증하지 않았다. API 테스트로 허용하지 않은 출처와 잘못된 식별자, 만료된 인증 정보를 검사했다.

### 관련 코드

- [웹 쿠키 처리](../apps/api/src/features/auth/webSession.ts)
- [인증 요청과 이관](../apps/web/src/lib/graphql.ts)
- [보호 화면의 계정 전환](../apps/web/src/features/auth/components/RequireAuth.tsx)
- [웹 세션 검사](../apps/web/tests/webSession.test.ts)
- [쿠키 발급과 인증 검사](../apps/api/src/features/auth/auth.resolvers.test.ts)
- [이관과 로그아웃 회귀 검사](../tests/web-session.spec.ts) · [두 탭 계정 전환 검사](../tests/account-management.spec.ts)

<a name="preview-task-delivery"></a>

## 룩북 작업 접수 후 전달 누락과 중복 실행 위험

### 문제

룩북 폴링을 Cloud Tasks로 바꾸면서 사용권을 예약한 뒤 작업 전달이 끊기거나, 같은 작업이 두 번 도착하는 경우를 검토했다. 운영 장애로 확인된 사례는 아니다.

### 원인

MongoDB 트랜잭션과 외부 큐 등록은 따로 끝난다. 등록 응답이 끊기면 서버는 큐에 작업이 남았는지 확신할 수 없다. 작업 자체를 새로 만들면 기존 예약과 유료 요청이 중복될 수 있다.

### 해결

기존 작업 ID를 유지하고 Scheduler가 미전송 작업을 다시 전달한다. 요청을 받은 워커는 ID와 대기 상태, 시도 횟수를 함께 확인해 한 번만 실행 권한을 얻는다. 이미지 요청 이후 결과를 확인할 수 없으면 기존 중단 처리를 유지한다. 장기 미전송 작업은 만료 전에 실패 처리와 예약 반환을 한 트랜잭션으로 묶었다.

### 개선 결과

전달 실패 후 같은 ID로 복구할 수 있다. 복구 호출도 중단되면 자동 반환을 보장할 수 없어 Scheduler 상태 확인이 필요하다.

### 검증

격리 MongoDB에서 동시 확보와 만료 전 예약 반환을 검사했다. Google 인증·전달과 이미지 생성은 모의 처리했다.

### 관련 코드

[작업 확보와 정산](../apps/api/src/features/outfit/preview-job.repository.ts) · [통합 테스트](../apps/api/src/features/outfit/preview-job.integration.test.ts)

<a name="request-limits"></a>

## 2026-12-26 — 여러 API 인스턴스가 요청 한도를 따로 집계할 수 있음

### 문제

코드 검토에서 프로세스 메모리로 요청 횟수를 관리하면 같은 계정의 요청이 여러 인스턴스로 분산될 때 각각 별도 한도가 적용되는 문제를 확인했다.

### 원인

인스턴스끼리 메모리를 공유하지 않는다. DB로 옮겨도 남은 한도 조회와 차감을 분리하면 동시 요청이 같은 잔량을 볼 수 있다. 인증 결과가 늦게 도착하면 다음 집계 기간의 실패 기록을 지울 수도 있다.

### 해결

MongoDB에서 집계 종류와 식별자의 해시를 문서 키로 사용한다. 서버 시각으로 기간 만료를 판단하고 한도 확인과 차감을 한 번의 원자적 갱신으로 처리한다. 로그인 결과는 예약 당시와 같은 집계 기간인 경우에만 반영한다.

### 개선 결과

여러 인스턴스가 한도를 공유한다. TTL 정리 전에도 만료된 기간을 갱신한다. 저장소 장애로 한도를 확인할 수 없으면 요청을 거절한다.

### 검증

격리한 MongoDB에서 두 클라이언트가 동시에 보낸 로그인 예약 24건 중 5건만 승인됐다. 환불, 초기화 뒤의 지연 응답, 만료와 TTL 인덱스 복구를 확인했다. Fastify에서 제한 초과 응답과 프록시 0개·1개 기준의 주소 집계도 확인했다. 실제 Cloud Run의 프록시 경로는 이 검사에 포함하지 않았다.

### 관련 코드

- [공유 한도 저장소](../apps/api/src/lib/requestLimits.ts)
- [두 클라이언트 통합 검사](../apps/api/src/lib/requestLimits.integration.test.ts)
- [요청 정책 검사](../apps/api/src/graphql/requestPolicy.test.ts)

<a name="regression-timeout"></a>

## 2026-12-26 — 빌드와 웹 회귀 검사가 한 작업의 30분 제한을 공유해 실행이 중단됨

### 문제

GitHub Actions에서 전체 웹 회귀 검사 398건 중 364건의 결과만 기록된 채 작업이 취소됐다. 같은 커밋의 첫 실행에서는 브라우저 검사에만 약 23분이 걸렸다.

### 원인

의존성 설치, 타입 검사, 단위 테스트, 빌드와 브라우저 검사가 같은 작업의 30분 제한을 공유했다. CI에서는 Playwright 워커 한 개가 모든 시나리오를 순서대로 실행했다. 별도로, 여러 페이지를 다시 불러오는 착용 기록 검사는 한 건에 30.7초가 걸려 테스트별 기본 제한도 초과했다.

### 해결

타입 검사와 단위 테스트, 빌드는 한 번만 실행한다. 이 작업이 성공하면 Playwright가 전체 목록을 네 묶음으로 나눠 서로 다른 러너에서 실행한다. 한 묶음에서 실패해도 나머지 검사는 계속하며, 실패 보고서 이름에는 실행 회차와 묶음 번호를 넣는다. 여러 화면의 저장 전후 기록을 비교하는 세 시나리오에만 60초를 허용했다.

### 개선 결과

각 러너는 약 100건을 담당한다. 운영 웹 발행 조건은 그대로 유지해 같은 커밋의 네 묶음이 모두 성공해야 전체 회귀 검사를 통과한다.

### 검증

로컬에서 CI 조건으로 Playwright 목록을 추출했다. 100건, 100건, 99건, 99건을 합친 결과가 전체 398건과 중복·누락 없이 일치했다. 워크플로 YAML과 기존 빌드 단계를 대조했고, 최종 검사는 빌드와 브라우저의 성공·실패·건너뜀 조합 9가지 중 둘 다 성공한 경우에만 통과했다. 시간 초과가 발생한 착용 기록 검사는 로컬 단일 워커에서 390px와 1440px 모두 통과했다. 이 비교로 원격 실행 시간이 얼마나 줄었는지는 알 수 없다.

### 관련 코드

- [변경 전 GitHub Actions 실행](https://github.com/MyeongwuKim/closet/actions/runs/51877404790) · [회귀 검사 워크플로](../.github/workflows/regression.yml)
- [실행 조건과 워커 수](../playwright.config.ts) · [발행 조건 검사](../scripts/check-regression-status.test.mjs)
- [착용 기록](../tests/planner-archived-items.spec.ts) · [코디북의 삭제된 옷](../tests/lookbook-archived-items.spec.ts) · [날짜별 코디 보존](../tests/planner-snapshots.spec.ts)

## 옷장에서 계절과 카테고리를 연속으로 누르면 계절이 풀리는 문제

### 문제

봄과 상의를 연달아 누르면 주소에 상의만 남았다.

### 원인

첫 번째 주소 변경이 렌더에 반영되기 전에 두 번째 입력이 이전 주소를 기준으로 필터를 작성했다.

### 해결

사용자가 필터를 바꿀 때 라우터의 flushSync 옵션으로 주소 변경을 즉시 반영한다.

### 개선 결과

연속 입력 후에도 두 조건을 함께 유지한다.

### 검증

Playwright에서 같은 작업 안에 두 번 클릭해 수정 전 계절 누락을 재현했다. 수정 후 주소의 두 조건과 봄 선택 상태를 확인했다.

### 관련 코드

- [옷장](../apps/web/src/features/closet/pages/ClosetPage.tsx) · [연속 입력 검사](../tests/closet-filters.spec.ts)

## 푸시 알림 설정에서 돌아올 때 옷 목록 조회가 늦으면 초점이 사라지는 문제

### 문제

PR #5에서 옷장 알림 설정을 닫은 뒤 두 번째 옷은 표시됐으나 진입 링크가 초점을 받지 못했다. 로컬에서 설정 화면을 새로고침하고 목록 응답을 늦추자 같은 오류가 재현됐다.

### 원인

설정 상세 화면은 닫힌 다음 프레임에 한 번만 진입 링크를 찾았다. 그 시점에 옷 목록이 로딩 중이면 링크가 아직 없고, 응답이 도착해도 복원을 다시 시도하지 않았다.

### 해결

닫기와 Escape 이동 시 진입 주소를 라우터 상태에 담는다. 복귀한 목록에서 주소가 일치하는 링크가 준비됐는지 확인하고, 다른 조작으로 초점이 이동하지 않았을 때 한 번만 복원한다.

### 개선 결과

복귀 시점의 캐시 유무와 관계없이 보던 옷과 연결된 링크에 초점을 돌려줄 수 있다.

### 검증

모의 목록 응답을 두 프레임 이후에 전달하는 검사에서 수정 전 초점 불일치를 확인했다. 수정 후 Chromium 워커 2개로 기존 복귀 검사와 지연 응답 검사를 포함한 알림·날씨 테스트 13건이 통과했다.

### 관련 코드

- [재발견 목록](../apps/web/src/features/closet/pages/WardrobeRediscoveryPage.tsx)
- [설정 초점 관리](../apps/web/src/features/settings/hooks/useSettingsDetailFocus.ts)
- [알림·날씨 검사](../tests/notification-weather.spec.ts)

## CI에서 MongoDB 시작 직후 복제 세트 초기화 연결 거부

### 문제

PR #2의 GitHub Actions에서 MongoDB 컨테이너 생성 직후 mongosh가 ECONNREFUSED로 종료돼 통합 검사를 시작하지 못했다.

### 원인

docker run --detach의 반환 시점과 mongod가 연결을 받는 시점은 다르다. 기존 실행기는 컨테이너 ID를 받은 직후 초기화를 한 번 시도했다.

### 해결

로컬과 Docker 모두 지정한 루프백 포트에 연결할 수 있을 때까지 최대 30초 대기한다. 복제 세트 이름 검증과 초기화, 쓰기 가능한 주 노드 확인은 기존 순서를 유지한다.

### 개선 결과

연결 거부 시 포트 연결만 재시도한다. 초기화 오류와 준비 시간 초과는 검사 실패로 처리한다.

### 검증

로컬에서 node scripts/qa-mongo.mjs로 12개 파일의 통합 검사 73건이 통과했다. CI에서는 node scripts/qa.mjs checks --docker로 같은 준비 절차를 실행한다.

### 관련 코드

- [MongoDB 통합 검사 실행기](../scripts/qa-mongo.mjs)

## 공유 사진 일괄 저장 후 옷장 스크롤 잠금이 남는 문제

### 문제

PR #4의 Chromium 회귀 검사에서 공유 사진 두 장을 저장하고 등록창이 사라진 뒤에도 body의 인라인 overflow가 hidden으로 남았다.

### 원인

수집함이 분석을 시작한 뒤 이전 경로로 이동하는 사이에 전역 등록창이 열릴 수 있다. 각 창이 독립적으로 overflow를 저장하면 등록창은 수집함이 이미 잠근 값을 기억한다. 이때 수집함이 먼저 닫히면 나중에 닫힌 등록창이 hidden을 다시 적용한다.

### 해결

공유 수집함과 단일·일괄 등록창에서 잠금 횟수를 공유하고 첫 창이 열리기 직전의 값만 보관한다.

### 개선 결과

창의 종료 순서와 관계없이 마지막 창이 닫힐 때만 원래 overflow를 복원한다. 공유 원본 정리와 저장 순서는 유지했다.

### 검증

모의 공유 사진을 사용하는 Playwright 수집함·일괄 등록 검사 29건이 로컬에서 통과했다. 저장 후 이전 overflow와 원본 정리 결과를 확인하는 기존 검사를 유지했다.

### 관련 코드

- [등록창 스크롤 잠금](../apps/web/src/features/closet/utils/registrationScrollLock.ts)
- [공유 사진 회귀 검사](../tests/wardrobe-share-intake.spec.ts)

<a name="credit-history-subscription"></a>

## 개발 환경에서 사용권 내역 재구독 시 조회가 두 번 전송됨

### 문제

Playwright로 설정의 사용권 안내창을 한 번 열었을 때 1440px 화면에서 내역 요청이 두 번 잡혔다. 같은 시각에 시작한 첫 요청은 취소되고 두 번째 요청은 성공했다.

### 원인

개발 환경의 React StrictMode는 마운트 직후 구독을 해제하고 다시 연결한다. 조회 함수가 TanStack Query의 취소 신호를 전송 함수에 넘기면 마지막 구독자가 사라질 때 진행 중인 요청도 취소된다. 곧바로 같은 키를 구독해도 기존 요청을 이어받지 못한다.

### 해결

최근 50건을 읽는 내역 조회에서는 취소 신호를 소비하지 않아 재구독 시 진행 중인 요청을 공유하도록 했다. 계정과 잔액별로 조회 키를 구분하고 구독이 없는 완료 결과는 캐시에 남기지 않는다.

### 개선 결과

안내창을 열 때 내역을 한 번 조회하고 사용·충전 필터 전환은 받은 목록 안에서 처리한다.

### 검증

모의 GraphQL을 사용한 Chromium 390px·1440px에서 요청 횟수와 필터를 두 차례 확인했다. 내역만 실패한 경우 잔액을 유지하고 다시 조회하는 검사도 통과했다. 운영 요청 수는 측정하지 않았다.

### 관련 코드

- [사용권 내역 조회](../apps/web/src/features/lookbook/api/previewCreditQueries.ts)
- [사용권 안내창 회귀 검사](../tests/ai-credit-history.spec.ts)

<a name="chat-recommendation-credit-key"></a>

## 채팅 재추천 순번만 바뀌어 같은 결과가 두 번 정산됨

### 문제

채팅 추천 개발 중 같은 옷장과 요청으로 재추천 순번만 0에서 1로 변경했다. 모의 모델은 한 번 호출됐지만 사용권 저장소에서 두 번 성공 정산되는 현상을 재현했다.

### 원인

일반 추천은 순번에 따라 모델에 전달하는 조합을 순환한다. 채팅에서는 추천 가능한 의류와 조합을 별도로 선별하므로 순번만 달라져도 모델 입력은 같았다. 실행기는 결과를 재사용했지만 사용권 키에는 순번이 남아 새 요청으로 처리됐다.

### 해결

채팅에서만 사용권 키의 순번을 0으로 통일한다. 실제로 본 코디가 제외되거나 후보가 바뀌는 경우를 구분하도록 조합별 옷 번호와 수정 시각을 해시해 실행기와 사용권 양쪽에 전달한다.

### 개선 결과

같은 대화와 후보에 순번만 바꿔 두 번 요청하면 첫 번째 결과를 재사용한다. 일반 추천의 순번 처리는 유지한다.

### 검증

`apps/api`에서 `node --import tsx --test src/features/outfit/today-outfit-recommendation.service.test.ts`를 실행했다. 순번 회귀 사례에서 모의 모델 호출과 성공 정산이 각각 한 번이었다. 실제 계정의 사용권은 사용하지 않았다.

### 관련 코드

- [추천과 정산 입력](../apps/api/src/features/outfit/today-outfit-recommendation.service.ts)
- [채팅 후보 해시](../apps/api/src/features/outfit/outfit-chat-selection.ts)
- [추천 회귀 검사](../apps/api/src/features/outfit/today-outfit-recommendation.service.test.ts)

<a name="chat-replacement-state"></a>

## 교체 취소 후 저장 대상이나 되돌리기 상태가 달라짐

### 문제

개발 중 첫 코디에서 두 번째 코디의 옷을 바꿔 달라고 입력하고 미리보기를 취소하자 두 번째 코디가 선택된 채 일정에 저장됐다. 교체를 확정한 뒤 스타일 변경의 사용권 확인을 취소하면 옷은 남아도 되돌리기가 사라졌다.

### 원인

교체 후보를 조회하기 전에 선택 번호를 바꾸면서 임시 미리보기가 저장 대상까지 바꿨다. 되돌리기 내역은 결과 컴포넌트에만 남아 있어 사용권 확인 후 결과를 다시 열면 사라졌다. 교체 조건을 공통 요청에 합쳐 보관하면 다른 코디로 이동해도 이전 교체의 필수 옷과 제외 조건이 적용됐다.

### 해결

미리보기에는 대상 번호만 전달하고 사용자가 확정할 때 번호와 옷을 함께 바꾼다. 교체 전 조합과 변경한 옷 ID를 해당 코디에 연결해 대화에서 복원할 수 있도록 했다. 공통 요청은 유지하고 다음 추천을 계획할 때 선택한 코디의 변경 조건을 반영한다.

### 개선 결과

교체를 취소하면 보고 있던 코디가 그대로 남는다. 추천 승인을 취소한 뒤에도 직전 교체를 되돌릴 수 있고 다른 조합의 조건은 유지된다.

### 검증

모의 GraphQL과 Chromium 320·390·1440px에서 번호를 지정한 교체 취소, 추천 승인 취소 후 되돌리기, 일정·코디북에 저장한 옷 ID 일치를 확인했다. 웹 단위 테스트에서 교체와 제외 조건이 다른 조합으로 넘어가지 않는지 확인했다. 실제 DB와 유료 AI, 실기기는 사용하지 않았다.

### 관련 코드

- [교체 확정과 취소](../apps/web/src/features/plan/components/today-outfit-recommendation/ConversationResult.tsx)
- [코디별 조건](../apps/web/src/features/plan/utils/conversationOutfit.ts)
- [교체 회귀 검사](../tests/conversation-replacements.spec.ts)

<a name="chat-choice-motion"></a>

## 코디를 전환할 때 카드가 들썩임

### 문제

코디 1~3을 누를 때마다 화면이 들썩인다는 제보를 받고, 길이가 다른 설명을 넣은 모의 추천으로 재현했다.

### 원인

선택 번호를 React 키로 사용해 번호가 바뀔 때마다 카드가 새로 생성됐다. 그때마다 아래에서 올라오는 진입 애니메이션도 다시 시작됐다. 모션을 꺼도 요약이 한 줄 늘어나면 설명 버튼이 아래로 밀렸다.

### 해결

같은 추천 안에서는 카드 요소를 유지하고 선택한 옷과 문구만 교체했다. 여러 코디를 비교할 때는 제목 한 줄과 요약 두 줄의 공간을 확보하고, 나머지 설명은 상세에서 읽도록 했다.

### 개선 결과

수정 전 390px 화면에서 전환 직후 사진 영역이 약 12px, 1440px에서 설명 버튼이 약 22px 움직였다. 수정 후 같은 시나리오에서 탭, 사진, 설명 버튼의 세로 위치가 유지됐다.

### 검증

모의 GraphQL과 Chromium에서 320·390·1440px 화면으로 코디 1→3→2를 전환했다. 390px에서는 애니메이션을 켜고 카드가 다시 움직이지 않는지 확인했다. 실기기와 유료 AI는 사용하지 않았다.

### 관련 코드

- [추천 결과 카드](../apps/web/src/features/plan/components/today-outfit-recommendation/ConversationResult.tsx)
- [전환 위치 회귀 검사](../tests/conversation-replacements.spec.ts)

<a name="preview-accessory-ids"></a>

## 완료 알림에 변경 후 코디의 소품이 섞임

### 문제

목 아래로만 보이는 AI 룩북에서 모자와 안경을 옷장 사진으로 따로 보여 주는 기능을 개발하면서 재현한 문제다. 비니를 넣고 룩북을 생성한 뒤 코디를 볼캡으로 바꾼 상황에서 이전 완료 알림을 열면 비니 대신 볼캡이 표시됐다.

### 원인

완료 알림의 이미지 ID로 당시 결과를 조회했지만 소품은 현재 편집 중인 코디에서 가져왔다. 생성 당시의 아이템 ID 목록은 코디가 달라졌을 때 저장을 막는 데만 쓰여, 하나의 미리보기에 서로 다른 시점의 조합이 섞였다.

### 해결

코디 상세와 코디 맞춰보기 모두 완료 링크에 담긴 아이템 ID 순서로 소품을 찾는다. 코디 상세에서는 저장된 코디의 옷 정보도 함께 조회해 삭제된 옷의 표시 정보를 활용한다. 찾을 수 없는 ID는 건너뛴다.

### 개선 결과

완료 링크에서 비니 사진이 표시되고 나중에 추가한 볼캡은 보이지 않았다. 현재 코디와 구성이 다를 때 저장을 막는 동작도 유지됐다. 당시의 소품 ID로 현재 조회 가능한 옷장 사진을 표시하므로 같은 아이템의 사진 자체를 교체하면 새 사진이 보인다.

### 검증

모의 GraphQL과 Playwright Chromium에서 현재 코디의 모자를 바꾸고 조회되지 않는 ID를 완료 링크에 포함한 회귀 테스트가 수정 전 실패하고 수정 후 통과했다. 새 생성 요청이 없는지, 기존 구성과 일치할 때는 완료 알림에서 저장할 수 있는지도 확인했다. 실기기 푸시와 유료 이미지 생성은 실행하지 않았다.

### 관련 코드

- [완료 링크 해석](../apps/web/src/features/lookbook/pages/LookbookPage.tsx)
- [아이템 ID 복원](../apps/web/src/features/lookbook/utils/savedOutfitItems.ts)
- [코디 상세](../apps/web/src/features/lookbook/components/OutfitDetailModal.tsx)
- [코디 맞춰보기](../apps/web/src/features/lookbook/pages/OutfitComposerPage.tsx)
- [완료 알림 회귀 검사](../tests/preview-job-recovery.spec.ts)
