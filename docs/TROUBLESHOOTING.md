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
