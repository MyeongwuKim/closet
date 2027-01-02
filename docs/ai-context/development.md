# 개발과 검증 참고

각 명령의 작업 디렉터리는 저장소 루트다. 버전과 스크립트 정의는 [루트 package.json](../../package.json)과 각 앱의 `package.json`에 있다.

## 실행과 환경

| 목적 | 명령 |
| --- | --- |
| 의존성 설치 | `pnpm install` |
| 로컬 API·웹·Metro·iOS 시뮬레이터 | `pnpm local` |
| 웹·API 개발 | `pnpm dev` |
| 개별 개발 | `pnpm web:dev` / `pnpm api:dev` |
| 로컬 API | `pnpm api:local` |
| Expo 개발 클라이언트 | `pnpm native:dev` |
| 네이티브 웹 번들 생성·반영 | `pnpm native:bundle` / `pnpm native:web:sync` |
| iOS 로컬 연결·시뮬레이터 설치·실기기 | `pnpm native:ios:local` / `pnpm native:ios:install` (기존 `pnpm native:ios:simulator`와 동일) / `pnpm native:ios:device` |
| Android 로컬 | `pnpm native:android:dev` |

| 환경 | 참고 파일 | 주요 값·조건 |
| --- | --- | --- |
| API | `apps/api/.env`, `apps/api/.env.development`, `apps/api/.env.local` | `.env`는 공통 설정이며 환경별 파일에는 `DATABASE_URL` 등 달라지는 값만 둔다. 사용할 `OPENAI_API_KEY`·이미지 저장소 등의 서버 설정은 별도 준비 대상이다. 실제 환경 파일은 Git에서 제외한다. |
| 웹 | [apps/web/.env.example](../../apps/web/.env.example) | `VITE_API_URL`. 전송 함수의 미설정 기본 주소는 `http://localhost:4000`이다. |
| 네이티브 | [apps/native/.env.example](../../apps/native/.env.example) | `EXPO_PUBLIC_API_URL`과 선택한 앱 환경. 실제 기기에서 접근 가능한 API 주소가 필요하다. |

macOS에서 `pnpm local`은 `api:local`, `web:dev`, `native:ios:local`을 병렬로 실행한다. 시뮬레이터에 로컬 개발 앱이 없으면 먼저 `pnpm native:ios:install`로 설치한다. Expo 단축키는 기존대로 사용할 수 있다. Ctrl+C를 누르거나 한 명령이 종료되면 함께 시작한 서버도 종료한다. 로컬 앱은 내장 웹 번들을 사용하므로 웹 변경을 앱에 반영할 때는 기존 `pnpm native:web:sync`를 사용한다.

API 기본 포트는 4000이다. `pnpm api:dev`와 `pnpm dev`의 API는 `.env` 다음 `.env.development`를, `pnpm api:local`은 `.env` 다음 `.env.local`을 읽는다. 환경 파일 경로는 `apps/api` 기준이며 공통 파일과 선택한 환경 파일이 모두 필요하다. 같은 키는 환경별 파일의 값이 우선하며, 셸에서 이미 설정한 환경변수가 있으면 그 값이 최우선이다. 파일을 바꾼 뒤에는 명령을 다시 실행한다.

두 API 명령 모두 시작 전 Prisma Client를 생성하고 watch 모드로 실행한다. 환경변수는 애플리케이션 모듈을 읽기 전에 로드한다. `start`, `db:*`, 정리·평가 CLI에는 이 환경 선택을 적용하지 않는다. 서버 시작은 DB 저장소·인덱스 준비와 worker 실행도 포함한다. API를 띄우는 것만으로 격리된 테스트 환경이 만들어지지는 않는다.

`db:push`는 DB 스키마를 반영한다. 이미지 정리 CLI는 기본적으로 삭제 후보만 확인하고 `--execute`에서 실제 삭제한다. 환경 선택과 번들 전달 구조는 [네이티브](native.md#빌드-환경과-검사)에 있다.

## 재발견 푸시 직접 테스트

`pnpm api:push:rediscovery --login-id <테스트 ID>`는 해당 ID의 기존 `TestAccount`와 유효한 로그인 세션의 등록 기기 수만 조회한다. `--execute`를 붙여야 실제 재발견 푸시를 보낸다. 계정을 새로 만들거나 전체 사용자에게 발송하지 않으며 비밀번호·토큰·DB 주소는 출력하지 않는다.

기본 환경은 `local`이다. CLI가 API 모듈을 읽기 전에 `apps/api/.env`와 `.env.local`을 읽으며, `--env development`를 지정하면 환경별 파일을 `.env.development`로 바꾼다. 두 환경 파일이 필요하고 값의 우선순위는 위 API 실행 명령과 같다. `--help`는 환경 파일·DB 없이 동작한다.

```sh
# 계정·기기 확인만
pnpm api:push:rediscovery --login-id closet_test
# 해당 계정에 실제 발송
pnpm api:push:rediscovery --login-id closet_test --execute
# 개발 환경 DB의 계정에 실제 발송
pnpm api:push:rediscovery --env development --login-id closet_test --execute
```

이 명령은 수신 설정·주간 간격·발송 시간·후보 유무를 건너뛰고 기존 `pushService.sendRediscovery`를 호출한다. 기기에서는 같은 환경의 최신 앱으로 해당 ID에 로그인하고 알림 권한을 허용해야 한다. Expo의 접수 성공은 실제 수신 확인과 다르다. 알림을 누르면 `/closet/rediscovery`의 실제 후보를 조회하므로 후보가 없으면 빈 상태를 보여준다. 옷·착용 기록·당일 선정·노출·수신 설정·자동 발송 예약을 변경하거나 AI를 실행하지 않는다. 자동 검사인 `send-rediscovery-push.test.ts`는 DB·푸시를 대체해 입력·환경 우선순위·대상 제한·조회/발송 분기를 확인한다.

## Cloud Run API 이미지

루트 [Dockerfile](../../Dockerfile)은 Node 22 Debian 환경에서 API와 공용 타입의 의존성을 설치하고 Prisma Client 생성 및 API TypeScript 빌드를 수행한다. 저장소 루트를 컨텍스트로 `docker build -t wearroom-api .`를 실행한다. [.dockerignore](../../.dockerignore)는 API 빌드 입력만 허용하고 환경 파일·다른 앱·로컬 의존성·캐시·테스트를 제외한다. 런타임은 pnpm 링크와 Prisma 생성 결과를 유지하기 위해 빌드 단계의 의존성을 복사하므로 개발 의존성도 포함한다.

Cloud Build 인라인 구성은 `docker build ... . -f Dockerfile` → Artifact Registry push → Cloud Run 서비스 업데이트 순서를 사용한다. 개발 트리거는 `^develop$`를 대상으로 한다. 파일을 해당 브랜치에 push해야 원격 빌드에 반영된다. DB 주소·인증키·`WEB_ORIGIN`은 이미지에 넣지 않고 Cloud Run 환경변수/보안 비밀로 전달한다. 서버는 Cloud Run의 `PORT`를 사용하며 `0.0.0.0`에 바인딩한다. Hugging Face 캐시는 쓰기 가능한 `/app/.cache/huggingface`이며 인스턴스 교체 시 보존되지 않는다.

빌드는 DB 연결이나 스키마 변경을 수행하지 않는다. 실제 서버 시작은 저장소 초기화와 worker 실행을 포함하므로 시작 검사는 격리된 테스트 환경에서만 수행한다. Cloud Run 요청 기반 CPU/최소 인스턴스 0에서는 요청 밖의 worker 상시 실행을 보장하지 않는다. 배포 전 작업 큐와 예약 작업의 실행 조건을 별도로 확인한다.

웹 번들 R2 발행·앱 강제 업데이트의 설정과 실행 명령은 [웹 번들·앱 업데이트](web-bundle-updates.md)에 있다.

### 룩북 Cloud Tasks

룩북은 Cloud Tasks로만 실행한다. 아래 세 환경 변수를 모두 생략하면 다른 API는 사용할 수 있지만 내부 실행·복구 경로는 등록되지 않으며 룩북 생성은 사용권 예약 전에 `AI_CONFIGURATION_ERROR`로 거절된다. 일부만 설정하거나 형식이 틀리면 서버 시작이 중단된다. 다른 백그라운드 워커의 CPU 할당 조건은 그대로 유지한다.

- `PREVIEW_TASK_QUEUE`는 `projects/PROJECT/locations/REGION/queues/QUEUE` 형식이다. Cloud Tasks API를 켜고 API 런타임 서비스 계정에 해당 큐의 Tasks Enqueuer와 전용 호출 계정에 대한 actAs 권한을 부여한다. 인증은 ADC를 사용한다.
- `PREVIEW_TASK_ORIGIN`은 경로와 끝 슬래시 없는 HTTPS API 주소다. `PREVIEW_TASK_SERVICE_ACCOUNT`는 호출 전용 서비스 계정 이메일이다. 두 내부 POST 경로 모두 이 계정과 origin을 audience로 하는 Google OIDC 토큰을 검증한다.
- Tasks는 `/internal/preview/run`에 작업 ID만 전달한다. 전달 제한은 600초다. Cloud Run 제한은 이보다 길게 설정하고 큐의 재시도 최소 간격은 3초 이상으로 둔다.
- Cloud Scheduler에서 동일한 OIDC 설정으로 `/internal/preview/recover`를 5분마다 POST하도록 구성한다. 만료 임대와 1분 이상 대기한 작업을 확인한다. 같은 시간대(1시간)에는 작업 이름을 재사용한다. 만료까지 1시간 이하인 미전송 작업은 실패 처리하고 예약을 반환한다. 복구 경로도 장기간 중단되면 24시간 TTL로 기록이 삭제될 수 있어 호출 실패와 대기 시간을 모니터링한다.
- 전환 후 테스트 계정의 접수·완료·알림과 중복 전송을 확인한다.

## 타입과 정적 검사

| 대상 | 명령 |
| --- | --- |
| 웹 타입 | `pnpm --filter @closet/web exec tsc -b` |
| 웹 lint | `pnpm --filter @closet/web lint` |
| API 타입 | `pnpm --filter @closet/api typecheck` |
| 공용 타입 | `pnpm --filter @closet/types typecheck` |
| 네이티브 타입 | `pnpm --filter @closet/native typecheck` |
| E2E 코드 타입 | `pnpm typecheck:e2e` |

웹에는 전용 `typecheck` 스크립트가 없다. 루트 `pnpm typecheck`는 네이티브 검사에 포함된 웹 빌드를 통해 웹 타입을 간접 검사하며 네이티브 환경 설정과 번들 생성이 필요하다. 루트 `pnpm lint`는 스크립트가 정의된 웹 패키지만 검사한다.

## 로컬 QA와 CI

루트에서 Node 22 최신 패치 또는 24, pnpm 10.20.0으로 실행한다. 처음에는 `pnpm install --frozen-lockfile`과 `pnpm exec playwright install chromium`이 필요하다. 브라우저 검사는 127.0.0.1의 4173 포트를 단독 사용한다.

| 명령 | 범위 |
| --- | --- |
| `pnpm qa:quick` | HEAD와 다른 추적 파일과 Git이 무시하지 않는 새 파일을 기준으로 선택한다. 커밋한 변경까지 보려면 `QA_BASE=origin/develop pnpm qa:quick`처럼 비교 기준을 지정한다. |
| `pnpm qa:quick plan` | 웹 단위·컴포넌트와 플래너 관련 브라우저 검사. 다른 범위는 `auth`, `closet`, `lookbook`, `profile`, `recommend`, `settings`, `wear-history`, `weather`, `web`(단위), `api`(단위), `native`, `scripts`, `bundle`이다. |
| `pnpm qa:quick tests/plan-swipe.spec.ts` | 지정한 브라우저 파일만 실행한다. 파일 여러 개와 줄 번호도 지정할 수 있다. |
| `pnpm qa:all` | 타입, 웹 lint, 릴리스 도구와 정책 검증, API·웹·네이티브 단위 검사, 격리 MongoDB 통합 검사, 빌드, 오프라인 번들과 전체 모의 브라우저 검사를 실행한다. |
| `pnpm qa:ui tests/plan-swipe.spec.ts` | Playwright UI에서 단계별 동작과 화면을 확인한다. 파일명을 생략하면 기본 브라우저 검사 전체를 탐색한다. |
| `pnpm qa:report` | 최근 QA 요약 또는 Playwright HTML 보고서를 로컬에서 연다. 서버 종료는 Ctrl+C로 한다. |

빠른 검사는 경로와 파일명을 기준으로 고른다. 공통 변경에는 단위 검사와 주요 화면을 포함한다. 검사 대상이 없으면 성공 처리하지 않는다. 기능별 이름과 기대값·실제값은 상세 로그 또는 브라우저 보고서에서 확인한다. 각 QA 실행의 `qa-results/<실행 시각>-<종류>/`에 `index.html`, 단계별 로그와 자동화용 `results.json`을 둔다. 브라우저 실패 시 스크린샷과 Trace를 보관한다. 내려받은 CI 산출물은 압축을 풀고 `pnpm exec playwright show-report <index.html이 있는 폴더>`로 연다. 보고서·Trace는 테스트 데이터와 요청 내용을 포함할 수 있어 공개하지 않는다.

`pnpm test:integration:api`는 로컬 `mongod`와 `mongosh`로 임시 단일 노드 복제 세트를 구성한다. 파일마다 별도 DB와 필요한 실행 플래그를 지정하고 종료 시 임시 데이터를 정리한다. Linux에서 Docker를 사용하면 `pnpm qa:all --docker`로 실행한다. CI는 Docker의 호스트 네트워크에서 루프백에만 바인딩한다. 기존 운영 DB 주소를 지정하지 않는다. 통합 파일을 추가하면 [격리 실행기](../../scripts/qa-mongo.mjs)의 DB 이름과 플래그도 등록해야 한다.

`typecheck:e2e`는 실제 AI 검사 코드도 타입만 확인한다. 유료 AI 호출, 운영 API·DB, 발행, 실기기 권한·카메라·푸시와 네이티브 설치는 자동 회귀 검사에서 제외한다. 웹 컴포넌트의 정적 렌더링은 웹 단위 검사에 포함하고 화면 동작은 Playwright에서 확인한다.

[회귀 검사](../../.github/workflows/regression.yml)는 develop·main 대상 PR의 생성·추가 커밋·재오픈, main push, 수동 실행에서 동작한다. Node 22에서 `node scripts/qa.mjs checks --docker`와 Chromium 4개 묶음(묶음별 실행기 3대, 실행기당 워커 2개)을 병렬 실행하고 결과를 14일간 보관한다. 두 브랜치 보호 규칙에 GitHub Actions의 **TypeScript, build, and Playwright gate**를 필수 검사로 지정한다. 네 묶음 중 하나라도 실패하거나 완료되지 않으면 통과할 수 없다. [PR 알림](../../.github/workflows/notify-pr-opened.yml)은 동일 저장소의 `pull_request` 생성 이벤트(`opened`) 첫 실행만 처리하며 필수 검사에 포함하지 않는다. Discord가 메시지 ID를 반환하면 전송 확인을 기록하고, 응답 본문과 웹훅 주소는 출력하지 않는다.

각 실행기는 Playwright의 기존 `--shard=N/4 --list`에서 순번을 기준으로 3분의 1씩 실행한다. [분산 실행 검사](../../scripts/qa-browser-lane.mjs)는 실제 실행 ID와 배정한 ID를 대조하고, 누락·중복·건너뜀을 실패로 처리한다. 최종 판정에서 12개 실행기의 완료 여부도 확인한다.

동일 저장소 PR의 최종 판정 뒤에 별도 작업이 Discord로 결과를 알린다. 취소된 이전 실행은 알리지 않는다. 브라우저 건수는 12개 실행기의 Playwright JSON 보고서에서 집계하고 누락 시 수신한 보고서 개수만 표시한다. 실패한 테스트가 있으면 첫 실패 이름과 실행 링크를 제공한다. 소요 시간은 GitHub 실행 시작부터 알림 작성 시점까지이며 시간 조회 실패 시 생략한다. 알림 실패는 필수 검사 결과에 영향을 주지 않는다. PR을 올린 뒤에는 링크와 CI 시작 상태를 먼저 공유한다.

운영 웹 발행은 같은 SHA의 main push 또는 수동 회귀 검사 성공만 인정한다. PR 성공은 운영 발행에 사용하지 않는다. develop에 regression.yml 또는 package.json을 푸시하면 개발 웹 번들 발행이 실행될 수 있다. 개발 API 빌드 트리거도 별도로 확인한다. 두 브랜치에 반영할 때는 각 브랜치의 최신 상태에서 QA 파일만 적용하고 앱 변경은 섞지 않는다.

## 단위 테스트와 통합 테스트

API 테스트는 주로 구현 옆의 `*.test.ts`, 웹 단위 테스트는 `apps/web/tests/*.test.ts`, 네이티브 테스트는 `apps/native/scripts/*.test.mjs`에 있다. API에 설치된 `tsx`로 TypeScript 테스트를 실행할 수 있다.

`pnpm test:unit:api`와 `pnpm test:unit:web`은 각각 API `src`와 웹 `tests` 아래의 `*.test.ts`를 재귀적으로 찾고 `*.integration.test.ts`는 제외한다. 둘 다 API의 `tsx`를 사용하고, 웹 단위 검사는 웹의 JSX 설정을 함께 읽고 `scripts/web-unit-css.mjs`로 브라우저용 CSS import만 빈 모듈로 처리한다. CSS 로더는 Node 22.15 이상(또는 Node 24)을 사용하며 실제 웹 빌드에는 적용되지 않는다. 처음 실행할 때는 `pnpm --filter @closet/api db:generate`로 Prisma Client를 준비한다. 단위 테스트에는 실제 API 서버나 DB 연결이 필요하지 않다.

```sh
# API 단위 테스트 한 파일
pnpm --filter @closet/api exec node --import tsx --test src/features/outfit/outfit-color-rules.test.ts

# 웹 단위 테스트 한 파일
pnpm --filter @closet/api exec sh -c 'TSX_TSCONFIG_PATH=../../apps/web/tsconfig.app.json node --import tsx --import ../../scripts/web-unit-css.mjs --test ../../apps/web/tests/formatPlanPeriodLabel.test.ts'

# 네이티브 위치 브리지
pnpm --filter @closet/native test:location-bridge

# TypeScript를 직접 import하는 네이티브 GraphQL 테스트
pnpm --filter @closet/api exec node --import tsx --test ../native/scripts/graphql-bridge.test.mjs
```

GraphQL·알림 이동처럼 TypeScript를 직접 import하는 `.mjs`는 로컬 Node 20 기준으로 로더 없는 `node --test`로 실행되지 않는다. 반면 자체 변환을 하는 카메라·위치 테스트 등에는 기존 패키지 명령이 있다.

`pnpm test:ai:rules`는 API의 `test:colors`에 정의된 일부 검사다. `outfit-style-rules.test.ts`, 설명·사용권·웹 추천 기록 테스트는 이 묶음 밖이므로 개별 파일 선택 대상이다.

| 실제 DB 통합 검사 | 실행 조건과 데이터 영향 |
| --- | --- |
| 여러 인스턴스의 요청 제한 | `TEST_DATABASE_URL=mongodb://127.0.0.1:포트/closet_limits_test_숫자`로 별도의 빈 로컬 DB를 지정하고 루트에서 `pnpm --filter @closet/api exec node --import tsx --test src/lib/requestLimits.integration.test.ts`를 실행한다. 독립 클라이언트의 동시 차감, 로그인 초기화·오류 복구·만료, TTL 인덱스 복구를 검증하고 테스트 컬렉션을 삭제한다. |
| 코디북 동시 저장 | 별도의 빈 `closet_outfit_test_숫자` MongoDB 복제 세트 DB를 `TEST_DATABASE_URL`로 지정하고 API 작업 디렉터리에서 `node --import tsx --test src/features/outfit/outfit-duplicate.integration.test.ts`를 실행한다. 동시 생성·수정 대상 제외·날짜 전용 복사본 보존을 확인하고 테스트 DB를 삭제한다. |
| 회원탈퇴 | `TEST_DATABASE_URL`에 별도의 빈 `closet_account_test_숫자` MongoDB 주소를 지정하고 API 작업 디렉터리에서 `node --import tsx --test src/features/user/account-deletion.integration.test.ts`로 실행한다. 기존 컬렉션이 있으면 중단하며 트랜잭션을 지원하는 인스턴스가 필요하다. 테스트 계정 삭제·롤백·모든 세션 폐기·다른 계정 보존·늦은 이미지 저장·사진 정리 재시도를 확인하고 소유한 전용 DB만 종료 시 삭제한다. CF는 대체한다. |
| 공유 실행기·미리보기 작업·공통 사용권 | `AI_INTEGRATION_DATABASE`가 skip을 제어한다. DB 연결은 별도의 `DATABASE_URL`을 사용하며 플래그 자체가 주소를 테스트 DB로 바꾸지 않는다. |
| 이미지 참조·고아·삭제 옷 사진 정리 | `TEST_DATABASE_URL`에 별도의 빈 `closet_image_orphan_test_숫자` MongoDB 주소를 지정한다. `image-orphan-cleanup.integration.test.ts`와 `archived-wardrobe-image-cleanup.integration.test.ts`는 각각 독립 프로세스·별도 빈 DB에서 실행한다. 트랜잭션을 지원하는 테스트 인스턴스가 필요하며 종료 시 소유한 전용 DB를 삭제한다. CF는 대체한다. |
| 테스트 사용권 충전 | `TEST_CREDIT_REFILL_INTEGRATION_DATABASE`로 실행을 제어하고 별도 `DATABASE_URL`의 DB 이름이 `closet_credit_refill_test_숫자`인지 검사한다. 종료 시 해당 DB를 삭제하므로 새로 만든 빈 DB만 지정한다. |
| 착용 날씨 | `WEAR_WEATHER_INTEGRATION_DATABASE`로 실행을 제어한다. DB 이름이 `closet_wear_weather_test_숫자` 형식인지 검사한다. 종료 시 해당 DB를 삭제하므로 새로 만든 빈 DB만 지정한다. |
| 최근 착용 리마인드 | `RECENT_WEAR_INTEGRATION_DATABASE`로 실행을 제어하며 별도 `DATABASE_URL`의 DB 이름이 `closet_recent_wear_test_숫자`인지 검사한다. 기존 컬렉션이 없는 DB에서만 테스트 사용자·착용 기록을 만들고 로그인 GraphQL 조회를 검증한다. 종료 시 해당 DB를 삭제한다. |
| 스타일 프로필 허벅지 둘레 | `STYLE_PROFILE_INTEGRATION_DATABASE=1`과 별도의 빈 `DATABASE_URL`을 사용한다. `user-style-profile.integration.test.ts`는 DB 이름이 `closet_style_profile_test_숫자`이고 38바이트 이하인지, 컬렉션이 없는지 검사한다. 인증 GraphQL로 70cm 저장·조회, 생략 유지·null 삭제·범위 밖 거절을 확인하며 종료 시 소유한 전용 DB를 삭제한다. |

첫 그룹의 예시는 `shared-ai-executor.integration.test.ts`, `preview-job.integration.test.ts`, `preview-credit.integration.test.ts`다. 테스트 사용권 충전과 착용 날씨는 플래그에 `0`을 설정해도 실행된다. 검사를 건너뛸 때는 해당 변수를 설정하지 않는다. 환경과 파일별 정리 절차에 따라 실제 인덱스·테스트 데이터가 변경되므로 실행 전에 전용 DB 주소와 정리 범위를 확인한다.

## 브라우저 E2E

[playwright.config.ts](../../playwright.config.ts)는 `127.0.0.1:4173`에 웹 서버를 띄운다. 테스트에서 [mockApi fixture](../../tests/support/fixture.ts)를 사용하면 테스트별 메모리 데이터와 모의 로그인 토큰을 준비하고, GraphQL·업로드를 대체하며 허용되지 않은 외부 통신을 차단한다. 이 구성은 화면과 요청을 검증한다. 로그인 화면부터 시작할 때는 `test.use({ seedMockSession: false })`로 토큰 주입을 끈다. 실제 인증·권한·저장은 API 또는 DB 통합 테스트의 검증 범위다.

개별 실행 예시는 `pnpm exec playwright test tests/plan.spec.ts`다. 기본 설정은 `tests/ai-api`를 제외한다.

## 실제 AI 검사

[playwright.ai.config.ts](../../playwright.ai.config.ts)와 `tests/ai-api`는 실제 GraphQL 처리와 AI HTTP 호출을 검사한다. 계정·옷장·사용권 저장소는 테스트 데이터로 대체하고 DB 주소를 연결 불가능한 로컬 주소로 고정하지만 AI 요청에는 비용이 발생한다. 실행 명령은 `pnpm test:ai:api`다.

[evaluate-colors.ts](../../apps/api/src/cli/evaluate-colors.ts)는 `--live`가 있어야 실제 평가를 실행한다. 사진·원단 영역 fixture, 평가 단계·요청 상한을 사용하고 API 응답과 보고서를 저장한다. 계정·사용권 저장소 대체와 실제 유료 AI 호출은 별개다.

`test:classifier`는 실행 중인 API를 호출하고, `test:background`는 빌드 후 로컬 배경 제거 모델을 실행한다. `evaluate:*`도 일반 단위 테스트와 별개인 평가 스크립트다.

룩북 합성 평가는 `pnpm --filter @closet/api evaluate:lookbook`으로 사용법을 확인한다. `--live`에서만 최대 3회의 유료 생성을 실행하며 실제 DB·Cloudflare는 사용하지 않는다. 케이스·실측·시각 검토 기준은 [룩북 체형과 기장](lookbook-proportions.md#합성-평가)에 있다.
