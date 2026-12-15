# 트러블슈팅

## 2026-11-28 — 서버 이미지 처리 중 Cloud Run 메모리 한도 초과

### 문제 및 재현

무료 사용량 범위에서 운영하던 Cloud Run API에서 옷 사진 분석 요청 중 컨테이너가 종료되는 문제가 발생했다. 옷장 표시용 배경 제거(누끼)를 서버가 처리하는 구조였기 때문에 사진 등록이 중단되면 이후 AI 룩북에 사용할 옷 사진도 확보할 수 없었다.

당시 기록([README.md](../README.md), 커밋 `f369a2f`)에 따르면 약 125 KiB의 코트 사진은 로컬에서는 처리됐으나 앱에서는 등록 전 분석이 중단됐다. 같은 시각 Cloud Run 로그에서 512 MiB 메모리 한도를 초과한 628 MiB 사용량과 컨테이너 종료를 확인했다.

같은 사진의 배경 제거를 Mac에서 반복 실행한 당시 측정 기록은 다음과 같다.

| 측정 시점 | API 프로세스 메모리 |
| --- | ---: |
| 실행 전 | 약 240 MiB |
| 첫 번째 실행 후 | 약 2.9 GiB |
| 두 번째·세 번째 실행 후 | 약 4.9 GiB |

Mac의 프로세스 메모리 측정값은 Cloud Run에서 필요한 메모리 용량을 의미하지 않는다. 당시 로그 원문이나 측정 파일을 이번에 다시 확인한 것은 아니며, 위 수치는 기존 README에 기록된 결과다.

### 원인

기존 사진 분석 API는 AI 옷 분류와 서버 배경 제거를 함께 실행했다. 배경 제거 경로는 Hugging Face Transformers의 BEN2 ONNX 모델(기본 설정)을 API 프로세스에서 로드하고, 이미지 디코딩·모델 추론·투명 PNG 인코딩을 수행했다. 모델을 메모리에 유지하는 구조였으므로 압축된 원본 사진의 파일 크기가 작아도 모델과 이미지 처리 중 메모리 사용량은 크게 증가할 수 있었다.

따라서 단순한 요청 시간 초과나 사진 용량 문제보다, 제한된 Cloud Run 메모리와 서버에서 실행하는 배경 제거 모델의 자원 요구량 사이의 불일치가 핵심이었다. 반복 실행에서 메모리가 높은 수준으로 유지된 것은 기록돼 있으나, 메모리 누수가 발생했다고 확정할 근거는 없다.

### 해결 방법

메모리 한도를 높여 서버 배경 제거를 유지하는 대안도 검토했지만, 옷장 표시용 누끼를 필수 서버 처리에서 분리하고 지원 기기에서 처리하도록 변경했다.

- **서버:** 신규 등록 요청은 `includeCutout: false`로 사진의 옷 종류·색상 등만 분류하고 로컬 배경 제거 모델을 호출하지 않는다. 기존 호환 API의 배경 제거 경로는 남아 있다.
- **네이티브:** 지원되는 iOS 17 이상 기기에서는 사용자가 배경 제거를 선택할 때 Apple Vision(`VNGenerateForegroundInstanceMaskRequest`)으로 전경을 추출해 투명 PNG를 생성한다. 처리 결과를 WebView에 반환하며, 실패하거나 지원하지 않는 환경에서도 원본 사진으로 등록할 수 있다.
- **사진 저장:** 원본을 필수 자산으로 저장하고, 누끼 등 편집된 표시 사진은 별도 자산으로 연결한다. 표시 사진이 따로 없으면 원본 자산을 함께 사용한다. 이미지 업로드는 기존 Cloudflare 직접 업로드 경로를 이용한다.
- **AI 룩북:** 서버 워커는 보유 옷의 원본 사진 URL을 우선 참조한다. 이전 등록에 원본 사진이 없으면 표시 사진 URL을 사용한다. 앞선 수정(`9adcd71`)에서 사진 바이너리를 서버가 내려받아 multipart로 재전송하던 방식도 HTTPS URL을 이미지 편집 API에 직접 전달하는 방식으로 바꿨다.

```text
변경 전: 옷 사진 → API 서버에서 분류 + ONNX 배경 제거 → 사진 등록 → 룩북 참조
변경 후: 옷 사진 → API 서버에서 분류만 수행
          └→ 선택적 iOS 기기 배경 제거 → 원본·표시 사진 등록 → AI 룩북에서 원본 URL 참조
```

네이티브로 옮긴 것은 **옷 사진의 배경 제거**이며, AI 룩북 이미지 생성 자체가 기기로 이전된 것은 아니다. 룩북 생성 요청과 결과 저장은 기존 서버 워커가 담당한다. 옷장에 누끼가 필요한지와 룩북에 원본 사진이 필요한지를 구분함으로써, 표시용 이미지 처리를 등록과 룩북 생성의 필수 조건에서 제거했다.

### 검증 결과

- 당시 README 기록: 동일한 코트 사진을 Mac의 Apple Vision으로 처리해 1000×1200 투명 PNG를 생성했다. 원본만 등록, 기기 누끼와 원본 함께 저장, 기기 처리 실패 후 원본 등록 흐름을 자동 테스트로 확인했다.
- 2026-12-05 재검증: 옷장 저장·분류 API 단위 테스트 32개, 네이티브 GraphQL 브리지 테스트 12개, 룩북 생성·워커·AI HTTP 관련 단위 테스트 44개가 각각 통과했다. 모의 요청으로 저장 계약, 기기 배경 제거 지원 여부 및 원본 URL 참조 경로를 확인했다. 네이티브 브리지 검사는 프로젝트 문서에 명시된 `tsx` 로더로 실행했다.
- 실제 iPhone에서의 Vision 처리 결과 및 변경 후 Cloud Run 메모리 사용량은 이번에 새로 측정하지 않았다. 따라서 감소한 메모리 수치나 운영 장애 재발률을 확정하지 않는다.

### 관련 코드 및 이력

- [backgroundRemover.ts](../apps/api/src/features/classification/backgroundRemover.ts): 기존 서버 배경 제거 모델 실행
- [classification.service.ts](../apps/api/src/features/classification/classification.service.ts): 분류 전용 처리와 기존 배경 제거 처리 분리
- [classifyClothing.ts](../apps/web/src/features/closet/api/classifyClothing.ts): 신규 등록에서 `includeCutout: false` 전달
- [WardrobeCutoutProcessor.swift](../apps/native/modules/wardrobe-cutout/ios/WardrobeCutoutProcessor.swift): Apple Vision 기반 기기 배경 제거
- [useWardrobePhotoCutout.ts](../apps/web/src/features/closet/hooks/useWardrobePhotoCutout.ts): 기기 처리 호출 및 원본 복귀
- [saveWardrobeItem.ts](../apps/web/src/features/closet/api/saveWardrobeItem.ts): 원본과 표시 사진의 업로드·저장
- [outfit-preview.service.ts](../apps/api/src/features/outfit/outfit-preview.service.ts): AI 룩북 원본 사진 우선 참조 및 URL 전달
- `f369a2f` — 원본 우선 등록과 앱 시작 화면 개선
- `9adcd71` — 사진 URL 직접 전달과 시간 초과 완화

사용자는 무료 사용량 범위에서의 서버 메모리 부족 문제와 기기 처리로 이전한 변경을 짚었다. AI 에이전트는 기존 README 및 수정 커밋으로 원인과 구현 범위를 확인하고, 현재 코드 검증 및 문서 정리를 수행했다. 당시 측정·구현의 상세 역할 분담은 별도로 확인되지 않는다.

## 2026-12-05 — iOS 공유 확장을 임베드할 때 Xcode 빌드 순환 의존성

### 문제 및 재현

사용자 요청에 따라 외부 이미지·스크린샷을 웨어룸으로 공유하는 iOS Share Extension을 추가했다. 로컬 앱에 확장 타깃을 생성하고 CocoaPods를 연결한 뒤 iOS Simulator용 Debug 빌드를 실행했을 때 `Cycle inside closet` 오류로 전체 앱 빌드가 실패했다. 확장 단독 컴파일은 성공했지만 호스트 앱에 포함하는 단계에서 오류가 발생했다.

### 원인 및 해결

Xcode 빌드 로그에서 다음 순환 경로를 확인했다.

- `.appex`를 호스트 앱에 복사하는 단계가 `[CP-User] [RNGoogleMobileAds] Configuration` 스크립트 뒤에 있었다.
- 해당 광고 설정 스크립트는 처리된 앱 `Info.plist`를 입력으로 사용하고 있었다.
- 앱의 `ProcessInfoPlistFile`은 임베드된 확장을 먼저 필요로 했다.

AI가 [with-wardrobe-share.cjs](../apps/native/plugins/with-wardrobe-share.cjs)의 Xcode 프로젝트 생성 로직을 수정했다. 확장 제품이 포함된 PlugIns 복사 단계만 찾고 호스트의 앞쪽으로 이동해 기존 단계들의 상대 순서를 유지한다. 생성된 Xcode 프로젝트를 수동 수정하는 대신 prebuild에서 이 순서를 매번 적용하므로 CocoaPods 스크립트 추가 및 반복 prebuild에서도 재현되지 않게 했다.

### 검증 결과

- 확장 타깃 생성·반복 prebuild·광고 스크립트 앞 복사 순서 등 [플랫폼 구성 테스트](../apps/native/modules/wardrobe-share/tests/platform-config.test.cjs) 4개 통과.
- 로컬 iOS prebuild와 `pod install` 후 `wearroomL` Debug iOS Simulator 전체 호스트 빌드를 다시 실행하여 `BUILD SUCCEEDED` 확인. 앱의 PlugIns에 공유 확장 제품이 포함된 것도 확인했다.
- 이 빌드는 `CODE_SIGNING_ALLOWED=NO`의 컴파일 검사다. 실제 기기에서 공유 메뉴와 App Group 서명·전달이 성공했는지까지 검증한 결과는 아니다.

## 2026-12-05 — 공유 수집함과 사진 자르기의 중첩 스크롤 잠금

### 문제 및 해결

사용자가 수집함에서 사진을 선택한 뒤 기존 자르기 화면으로 이어지고 분석을 시작하면 두 화면이 함께 종료된다. 구현 검토 중, 수집함의 `useLayoutEffect`와 자르기 화면의 `useEffect`가 각각 `document.body.style.overflow`를 저장·복원하므로 종료 순서에 따라 안쪽 화면이 바깥 화면의 이전 잠금 값인 `hidden`을 다시 복원할 수 있음을 확인했다. 기존 코드에서 이 종료 순서를 별도의 실패 테스트로 재현한 것은 아니다.

AI는 공유 수집함에 이미 스크롤 잠금이 있는 경우 [WardrobePhotoCropDialog](../apps/web/src/features/closet/components/WardrobePhotoCropDialog.tsx)의 독립 잠금을 비활성화하도록 변경했다. [SharedWardrobePhotoInboxPage](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)가 이 흐름에서는 본문 스크롤의 복원 책임을 가진다. 기존 단독 자르기 화면은 기본 잠금 방식을 유지한다.

### 검증

`tests/wardrobe-share-intake.spec.ts`의 공유 사진 분석·저장 완료 후 본문 스크롤 복원, 자르기 취소 및 수집함 복귀 후 복원 검사를 실행해 통과했다. 기존 사진 자르기 테스트도 통과했다. 모의 GraphQL과 네이티브 브리지를 사용한 브라우저 검증 결과이며 실제 기기 화면의 동작 검증은 별도다.

## 2026-12-05 — iOS 웹 이미지 공유 메뉴에 웨어룸이 표시되지 않는 경우

사용자가 아이폰 사진 앱에서는 웨어룸이 표시되지만 웹에서 이미지를 길게 눌러 공유할 때는 표시되지 않는다고 확인했다. 기존 공유 확장은 이미지 형식만 선언했고, 이미지 외 형식을 함께 제공하는 공유나 URL 공유는 처리하지 않았다. 실제 해당 웹페이지가 제공한 항목 유형은 기기에서 확인하지 못했다.

AI가 [공유 확장 설정](../apps/native/plugins/with-wardrobe-share.cjs)에 활성화 사전 버전 2와 웹 URL 한 개를 추가했다. [공유 확장](../apps/native/modules/wardrobe-share/ios-extension/WardrobeShareViewController.swift)에서는 이미지 파일을 우선 수집해 중복을 피하고, 파일을 담지 못했다면 공유한 HTTPS URL의 이미지 응답만 기기에서 직접 받는다. 인증·쿠키 없이 크기·형식·시간을 제한하며 기존 App Group 저장소의 이미지 검증과 수집 한도를 그대로 사용한다. HTML 상품 페이지는 수집하지 않는다.

플랫폼 구성 테스트 5개, 모의 URLSession 응답(이미지·HTML·실패 응답·크기 초과·빈 응답) 검사, iOS Simulator SDK의 Swift 타입 검사가 통과했다. 확인 시 연결된 아이폰은 사용 불가능 상태여서 Safari 공유 메뉴에 실제 표시되는지와 기기 내 저장은 새 빌드 설치 후 확인해야 한다.

## 2026-12-08 — 공유 사진 수집함에서 옷장으로 복귀하지 못하는 경우

사용자가 외부 URL로 담은 사진의 수집함에서 뒤로가기 실패와 분석 동작 이상을 보고했다. AI가 [SharedWardrobePhotoInboxPage](../apps/web/src/features/closet/pages/SharedWardrobePhotoInboxPage.tsx)를 확인한 결과, 목록에서 진입했을 때 닫기와 분석 접수 후 복귀가 동일한 `navigate(-1)` 경로를 사용하고 있었다.

브라우저에서 방문 기록 이동(`history.go`)이 전달되지 않는 조건을 모의하자 두 동작 모두 수집함 URL에 남았다. 분석 요청 자체는 호출되었으므로 분석 결과가 나오더라도 자르기 화면이 남을 수 있는 복귀 문제를 확인했다. 실제 iOS 기기에서 기록 이동이 실패한 원인까지 확인한 것은 아니다.

네이티브 WebView에서는 기존 검색·계절 조건을 유지한 옷장 경로로 직접 replace 이동하도록 변경했다. 일반 브라우저의 기록 기반 복귀와 원본 정리·분석 로직은 유지했다. `tests/wardrobe-share-intake.spec.ts`에 기록 이동 실패 조건에서 닫기와 분석 결과 표시를 검사하는 회귀 테스트를 추가했다.

수정 전 신규 회귀 테스트 2개가 실패했고, 수정 후 공유 수집함 Playwright 테스트 24개 모두 통과했다. 웹 타입 검사와 변경 파일 ESLint도 통과했다. 모의 네이티브 브리지·GraphQL을 사용했으며 실행 중인 iOS 시뮬레이터가 없어 실제 기기와 유료 AI 호출은 검증하지 않았다.

## 2026-12-08 — GPT-5 mini 종료 대응과 실API 검사 계약 차이

OpenAI의 GPT-5 mini 종료 공지(2026-12-11)를 사용자와 확인했다. 웨어룸은 비용을 고려해 GPT-6 Luna를 먼저 검증하기로 했다. AI가 분류·사이즈표·스타일 추천·오늘 추천의 공통 모델 설정을 `gpt-6-luna`, 추론 강도를 `low`로 변경하고 모델 설정을 AI 결과 및 추천 사용권 재사용 키에 포함했다. 기존 결과·기록을 삭제하지 않고 새 모델의 요청만 분리한다.

실API 오늘 추천 검사는 제공자 HTTP 200과 정상 후보 선택에도 이전의 설명 JSON과 설명 문구 위치를 검사해 실패했다. 현재 서비스는 후보 번호만 AI에서 받고 설명을 서버에서 생성하며 색감 명칭은 제목에 표시한다. [실API 검사 fixture](../tests/ai-api/fixture.ts)와 [색감 검사](../tests/ai-api/color-recommendations.api.spec.ts)를 이 계약에 맞췄고, 테스트 완료 푸시 설정 조회도 메모리로 대체했다.

관련 모의·단위 테스트 104개와 API·실AI 검사 타입 검사를 통과했다. 사용자가 승인한 합성 티셔츠·사이즈표, 오늘 코디·스타일 추천의 실제 Luna 요청도 성공했다. 작은 고정 샘플로 모델 호환성과 기본 결과를 검증한 것이며 전체 사진 분류 정확도나 기존 Mini와의 정량 비교는 아니다. 개발 Cloud Run 공개 health는 여전히 `gpt-5-mini`를 반환해 서버 배포와 환경 설정 반영은 별도로 필요하다.

## 2026-12-08 — 로컬 iOS 시뮬레이터에서 개발용 워크스페이스를 선택한 빌드 실패

사용자가 `expo run:ios`를 실행했을 때 Expo가 `ios/웨어룸(T).xcworkspace`를 선택해 존재하지 않는 `closet` 스킴으로 xcodebuild를 실행했고 종료 코드 65가 발생했다. 개발용 워크스페이스는 별도 `ios-dev` 프로젝트를 가리키는 진입점이므로 로컬 Debug 앱의 `wearroomL` 스킴과 일치하지 않는다.

AI가 기존 환경 선택·워크스페이스 보관 및 복원·prebuild 경로를 재사용하는 `pnpm native:ios:simulator` 명령을 추가했다. 실제 iPhone 16 Pro Simulator에서 prebuild와 로컬 Debug 빌드가 성공했고 설치·Metro 번들 실행을 확인했다. 기존 개발용 Xcode 진입점은 복원했다. `native:ios:local`은 기존대로 이미 설치된 앱에 연결만 한다.

## 2026-12-08 — 로그인 후 문 열림 모션이 준비 상태에서 멈춘 것처럼 보이는 문제

사용자가 로그인 후 시작 모션이 진행된 뒤 오래 준비 안내에서 멈춰 보인다고 보고했다. AI가 확인한 기존 UI는 번들 다운로드가 없는 일반 WebView 로딩에도 브라운 면을 92%까지 확장하고, 실제 첫 프레임이 올 때까지 대기했다. 실제 다운로드 진행 상태와 단순 준비 상태를 동일하게 표시했던 문제다.

[NativeWebViewLoading](../apps/native/src/components/native-webview/NativeWebViewLoading.tsx)과 [WardrobeProgressHero](../apps/native/src/components/wardrobe/WardrobeProgressHero.tsx)에서 일반 실행·로그인 후에는 코랄 화면과 작은 활동 표시만 유지하고, 실제 첫 화면 준비 신호 이후 한 번에 색 반전과 문 열림을 수행하도록 했다. 업데이트를 내려받는 경우에만 실제 진행 단계에 맞춰 브라운 면이 넓어진다. 로딩 조건과 권한 요청 자체는 유지했다.

iPhone 16 Pro Simulator의 실제 컴포넌트 미리보기에서 권한 안내, 지연된 준비 상태, 준비 완료 후 화면 전환을 확인했다. 시작 화면·권한 테스트 8개, WebView 번들·복구 테스트 20개와 네이티브 타입 검사가 통과했다. 미리보기의 준비 시간은 테스트용으로 지연시킨 값이며 실제 로그인 성능 측정은 아니다.

## 2026-12-08 — 옷장·코디북 목록 사진의 과도한 초기 요청

사용자가 목록 진입 시 사진을 기다리는 시간이 길다고 보고했다. AI가 모바일 브라우저에서 첫 페이지 20개에 데이터 응답 250ms, 이미지 응답 1,200ms 지연을 적용해 재현했다. 기존 브라우저의 `loading="lazy"` 설정에도 첫 페이지 사진 20개가 모두 요청되었다. Cloudflare 실제 variant 설정을 읽기 전용으로 확인한 결과 목록은 최대 1366×768인 public을 사용했고, 최대 400×400인 thumbnail이 별도로 존재했다.

[CatalogImage](../apps/web/src/components/CatalogImage.tsx)는 목록 사진에만 thumbnail을 선택하고, 공유 IntersectionObserver로 화면에서 160px 이내에 들어온 사진만 요청한다. 화면에 보이는 사진에는 높은 요청 우선순위를 부여한다. 로딩 중 카드의 사진 공간을 유지하고 썸네일 실패 시 기존 URL로 복구한다. 상세·화보의 기존 URL과 외부·서명 URL은 변경하지 않는다. 브라우저 모의 응답 검증은 실제 운영망의 다운로드 시간이나 절감률을 측정한 것이 아니다.

390×844 브라우저에서 옷장·AI 코디북·아이템 코디북 모두 최초 이미지 요청이 20개에서 6개로 줄었다. 스크롤 후 마지막 사진 요청, 썸네일 실패 복구, 카드 크기 유지와 기존 Masonry·페이지 조회를 포함한 E2E 9개, URL 변환 단위 테스트 2개, 웹 타입 검사와 변경 파일 lint를 확인했다.

### 변경 전후 성능 측정

사용자가 동일한 이미지·네트워크 조건에서의 비교 측정을 승인했고, AI가 프로젝트 코드를 수정하지 않고 별도 빌드와 브라우저 측정 환경을 구성했다. Cloudflare에서 실제 이미지 20개의 public·thumbnail 응답을 각각 다운로드한 뒤, 동일한 응답을 로컬 HTTPS 서버에서 재생해 외부 네트워크 변동을 배제했다. Playwright Chromium(390×844), 다운로드 1.5Mbps·업로드 750Kbps·지연 80ms 조건에서 변경 전후 각 화면을 5회씩 측정했다. 탭 선택부터 첫 사진 및 첫 화면의 전체 사진(옷장 6개, 코디북 4개)의 로드·표시까지 걸린 시간의 중앙값이다.

| 화면 | 캐시 없는 첫 진입: 첫 사진 | 캐시 없는 첫 진입: 전체 사진 | 캐시 재진입: 첫 사진 | 캐시 재진입: 전체 사진 |
| --- | ---: | ---: | ---: | ---: |
| 옷장 | 1,885 → 1,236ms (34.4% 감소) | 5,189 → 1,623ms (68.7% 감소) | 13.4 → 20.2ms | 19.4 → 36.3ms |
| 코디북 | 2,598 → 1,400ms (46.1% 감소) | 4,964 → 1,653ms (66.7% 감소) | 11.5 → 32.7ms | 17.7 → 49.0ms |

- 실제 이미지 응답 본문 20개 합계: public 1,171,206B → thumbnail 345,537B(70.5% 감소).
- 비교 측정의 초기 이미지 요청 수: 옷장 18 → 6개, 코디북 14 → 6개. 앞선 모의 응답 검사와는 별도 조건의 결과다.
- 캐시 재진입에서는 두 버전 모두 추가 이미지 다운로드가 없었으나, 변경 후 전체 사진 표시가 옷장 16.9ms, 코디북 31.3ms 늦었다. 관찰자 기반 요청 및 로딩 상태 처리의 추가 비용이 원인일 가능성이 있으나 개별 비용은 분리 측정하지 않았다.

초기 다운로드 용량과 화면 밖 요청을 줄여 첫 진입 병목을 완화한 효과를 확인했다. 단, 시간 측정은 통제된 브라우저 환경의 결과이며 실제 iOS WebView 및 모바일 통신망 성능 개선율로 해석하지 않는다. 관련 URL 변환은 [catalogImageUrl.ts](../apps/web/src/lib/catalogImageUrl.ts)에, 목록 요청·실패 복구 검사는 [catalog-images.spec.ts](../tests/catalog-images.spec.ts)에 있다.

## 2026-12-09 — 웹 번들 발행 전 Node 단위 테스트 모듈 로딩 실패

개발 R2 발행 CI 실행 `48079710353`의 웹 단위 검사에서 두 테스트 파일이 실행되기 전에 실패했다. AI가 로그를 확인하고 `pnpm test:unit:web`으로 동일한 실패를 재현했다.

- `outfitCompletionActions.test.ts`: `CatalogImage`가 추가한 CSS import를 Node의 ESM 로더가 처리하지 못했다. [웹 전용 CSS 로더](../scripts/web-unit-css.mjs)를 단위 검사에서만 적용해 실제 컴포넌트와 검증은 유지하고 CSS 부수 효과만 생략했다. Vite 번들과 브라우저 검증에는 적용되지 않는다.
- `profileMutationSession.test.ts`: 최근 착용 설정 화면에서 제거된 저장 훅을 계속 import했다. 제거된 훅의 테스트 분기만 정리하고 현재 프로필·알림 저장의 세션 변경 검사 15개를 유지했다.

로컬 Node 24에서 웹 단위 검사 217개, 웹 번들 발행 스크립트 21개, 네이티브 번들 검사 20개, 공용·네이티브 타입 검사, 웹 번들 빌드와 오프라인 번들 E2E 1개를 통과했다. 원격 CI 재실행 및 실제 발행은 검증하지 않았다.

## 2026-12-12 — 주간 편집에서 날짜별 저장이 일부 실패하는 경우

사용자는 여러 요일의 코디를 빠르게 담고 한 번에 저장하는 흐름을 선택했다. AI는 한 날짜의 배정 응답이 주 전체를 반환하고 편집 Store를 갱신하는 것을 확인했다. 동시에 요청하면 이전 주 상태를 담은 응답이 뒤늦게 적용될 수 있어 날짜순으로 한 건씩 저장한다.

[주간 편집 초안](../apps/web/src/features/plan/hooks/useWeeklyOutfitDraft.ts)은 저장 결과를 날짜별로 추적한다. 성공한 날짜는 초안에서 제거하고, 재시도할 수 있는 실패만 남긴다. Playwright에서 두 번째 날짜의 요청을 실패시켜 첫 날짜가 저장되고 재시도 시 두 번째 날짜만 전송되는 것을 확인했다. [주간 편집 회귀 검사](../tests/plan.spec.ts)

## 2026-12-16 — 체감 8°C 추천에서 니트와 두꺼운 외투 사이에 카디건이 반복됨

사용자가 테스트 계정에서 제보한 구성을 AI가 옷장 데이터로 재현했다. 기존 8°C 후보의 1·2위에 니트와 카디건, 코트 또는 다운 점퍼가 함께 들어갔다. 기존 점수는 중간 옷마다 1점을 더하고 다른 옷만으로 보온이 충분한지 확인하지 않았다. 점수만 바꿔도 아우터 순환 과정에서 적합도가 낮은 후보가 다시 포함될 수 있었다.

[보온 규칙](../apps/api/src/features/outfit/outfit-warmth.ts)과 [조합 생성](../apps/api/src/features/outfit/outfit-style-rules.ts)에서 상체 보온 합계를 목표 범위와 비교한다. 얇은 중간 옷이 후보 제한에 밀리지 않게 보충하고 겸용 집업은 한 번만 센다. [오늘 추천](../apps/api/src/features/outfit/today-outfit-recommendation.service.ts)에서 모델에 넘기기 전에도 같은 범위를 적용한다.

두 개발 계정의 11개 기온에서 서버 후보를 계산했다. 계정별 8°C 첫 추천과 이어지는 다섯 번의 서버 1순위에는 중간 옷과 외투를 함께 넣은 조합이 없었다. 모의 API 테스트로 8°C 니트·코트 조합에서 카디건이 모델 입력에 들어가지 않는 것을 확인했다. 실제 모델 선택과 착용자의 체감은 측정하지 않았다.

## 2026-12-16 — AI 룩북 생성 요청과 이미지 저장 시간 구분

사용자가 룩북 대기 시간이 길다고 제보했다. AI가 확인한 개발 계정의 기존 작업 한 건에서 등록부터 생성 요청 시작 기록까지 0.88초, 그 뒤 이미지 자산 등록까지 139.597초였다. 생성 응답 수신 시각이 없어 제공자 처리와 Cloudflare 전송 각각의 비중은 확인할 수 없었다.

[워커](../apps/api/src/features/outfit/preview-job.worker.ts)와 [이미지 저장](../apps/api/src/features/image/image.service.ts)에 구간별 시간을 기록하고, [앱용 출력](../apps/api/src/features/outfit/outfit-preview.service.ts)은 세로 비율과 생성 품질 설정을 유지하면서 픽셀 수를 줄여 JPEG로 요청한다. 앱 종료 후 복구를 위해 업로드와 자산 저장을 마친 뒤 완료하는 순서는 유지한다. 모의 테스트로 요청 형식·저장·단계별 로그·복구를 확인했다. 변경 후 실제 생성 소요 시간과 세부 표현 차이는 측정하지 않았다.
