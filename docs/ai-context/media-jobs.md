# 이미지와 생성 작업 맥락

## 옷 이미지 업로드

[saveWardrobeItem.ts](../../apps/web/src/features/closet/api/saveWardrobeItem.ts)는 서버 업로드 준비 → Cloudflare Images 전송 → 업로드 확인 → 옷장 저장을 연결한다. 서버의 [image.service.ts](../../apps/api/src/features/image/image.service.ts)는 이미지 메타데이터·상태·소유권과 전달 URL을 관리한다.

옷장 항목은 원본 이미지와 표시용 이미지를 구분한다. 분석 결과 확인 단계의 브라우저 object URL과 서버의 영속 이미지 자산은 별개다. 임시 URL 정리는 Store와 AppLayout 종료 경로에 있다.

[WardrobePhotoCropDialog.tsx](../../apps/web/src/features/closet/components/WardrobePhotoCropDialog.tsx)는 웹과 앱에서 선택한 사진을 전체 화면으로 보여준다. 사진별 자르기 범위를 드래그·핀치로 조정하며, 손잡이를 놓으면 약 0.9초 뒤 선택 영역을 중앙에 맞춘다. [WardrobeCropCanvas.tsx](../../apps/web/src/features/closet/components/WardrobeCropCanvas.tsx)는 중앙에 맞추는 동안과 그 이후에도 손잡이를 유지한다. 원본 안에서 범위를 바로 줄이거나 넓힐 수 있고 ‘범위 다시 조정’으로 원본 전체를 볼 수 있다. ‘이대로 분석’을 누르면 마지막 선택 영역만 브라우저에서 변환한다. 범위를 바꾸지 않은 파일은 그대로 사용한다.

[useWardrobeImageAnalysis.ts](../../apps/web/src/features/closet/hooks/useWardrobeImageAnalysis.ts)는 확인한 사진을 같은 세션에서 한 장씩 분류해 편집 전 원본과 함께 확인 대기열에 넣는다. 지원되는 iOS에서는 등록 확인 화면에서 선택 영역의 배경을 제거할 수 있다. 자르기 또는 배경 제거를 적용했으면 표시 사진과 원본을 별도 자산으로 저장하고, 편집하지 않았으면 하나의 자산을 두 필드에서 사용한다. 룩북 생성은 원본 URL을 우선 사용하고 이전 등록에 원본이 없으면 표시 사진을 사용한다. 일시 분류 실패는 옷장 팝업에서 다시 시도하거나 제외할 수 있다. 로그아웃·계정 변경 시 요청을 중단하고 임시 사진을 정리한다.

묶음 등록도 `saveWardrobeItem`의 업로드·한 벌 생성 경로를 재사용한다. 같은 후보의 업로드 완료 자산은 현재 로그인 세션의 메모리에 두고 실패 재시도에서 재사용하며, `registrationRequestId`로 서버의 중복 옷 생성을 막는다. 업로드 준비·전송·확인·생성과 결과 반영 사이에서 로그인 토큰과 취소 신호를 확인한다. 묶음 화면 종료·계정 전환은 진행 요청을 중단하며 다음 옷을 새 계정으로 저장하지 않는다. 영속 URL로 교체한 사진의 object URL은 성공 후 정리한다. 미저장 사진과 초안은 새로고침·앱 종료 후 복원하지 않는다.

## 목록 사진 전달

옷장 목록과 코디북 표지는 [CatalogImage](../../apps/web/src/components/CatalogImage.tsx)를 사용한다. Cloudflare 공개 `public` 전달 URL만 `thumbnail`로 바꾸며 실패 시 기존 URL로 복구한다. 공유 IntersectionObserver로 화면 근처 사진만 요청하고 보이는 사진을 우선한다. 상세·화보와 저장된 전달 URL은 기존대로 유지한다.

## 생성 작업과 복구

| 역할 | 진입점 |
| --- | --- |
| 웹의 요청 번호·진행 작업 복원 | [previewJobQueries.ts](../../apps/web/src/features/lookbook/api/previewJobQueries.ts) |
| 완료 이미지 조회·계정과 조합별 결과 복원 | [useCompletedOutfitPreview.ts](../../apps/web/src/features/lookbook/hooks/useCompletedOutfitPreview.ts) |
| 요청 검증·중복 접수·공개 상태·결과 경로 | [preview-job.service.ts](../../apps/api/src/features/outfit/preview-job.service.ts) |
| 영속 큐·예약·임대·상태 전환 | `apps/api/src/features/outfit/preview-job.repository.ts` |
| 생성·저장·중단 작업 복구 | [preview-job.worker.ts](../../apps/api/src/features/outfit/preview-job.worker.ts) |

같은 요청 번호는 재접수하지 않고 같은 입력의 진행 작업도 공유한다. 동기 호환 API의 응답 대기가 끝나도 서버 작업을 취소하거나 새로 생성하지 않는다.

웹의 `useGenerateOutfitPreviewJobMutation(inputScope)`는 계정·정렬된 옷 ID·스타일별 전역 mutation, 서버 작업 목록과 저장된 작업 ID를 함께 확인한다. 화면 이동·새로고침 후에도 복원 확인 중이거나 같은 입력의 작업이 진행 중이면 새 생성 버튼을 비활성화한다. 실제 실행도 같은 입력의 진행 Promise를 공유하고, 알려진 작업 ID·서버 진행 작업은 사용권 확인이나 새 접수 없이 이어받는다. 다른 조합·계정은 별도 범위이며 실패·중단이 확정되면 이전 요청 번호를 해제한다.

백그라운드 접수를 지원하는 iOS는 버튼에 표시된 잔액으로 사용 확인을 받은 뒤 작업 목록·잔액의 추가 조회를 기다리지 않고 요청 번호를 기록한 뒤 `StartOutfitPreview`를 네이티브로 보낸다. 서버가 중복 접수와 사용권 예약을 결정한다. iOS 앱은 접수 응답까지 실행 시간 연장을 요청한다. 접수된 작업의 이미지 생성·저장은 서버 워커가 처리하므로, 운영 배포에서는 클라이언트 조회가 없어도 워커가 실행되도록 [Cloud Run 실행 조건](development.md#cloud-run-api-이미지)을 확인한다.

생성 요청 중 백그라운드 전환으로 통신이 끊기면 앱이 다시 활성 상태가 됐을 때 같은 계정에서 끊긴 호출을 한 번 재시도한다. 접수는 최초 요청 번호로 다시 보내 응답 유실 전 서버에 등록된 작업을 그대로 돌려받는다. 작업 실패와 사용권 부족처럼 서버가 응답 코드로 확인한 상태는 기존 안내를 따른다.

플래너 날짜 상세도 `OutfitPreviewDialogView`로 진행·완료·실패를 표시한다. 생성 중 ‘닫고 계속 둘러보기’는 팝업만 닫는다. 다른 화면에서도 완료 알림의 ‘보러 가기’로 해당 작업 결과를 연다. 화면 이동·새로고침 후 돌아와도 ‘생성 과정 보기’로 기존 작업의 진행 팝업을 다시 연다. 이 동작은 `resumeExistingAsync`로 알려진 작업만 조회하며, 클릭 전후 완료·실패로 바뀌어도 새 생성·사용권 확인으로 넘어가지 않는다. 결과의 날짜 저장·코디북 추가 경로는 기존 저장 동작을 사용한다.

완료 결과는 계정·정렬된 옷 ID·스타일별 작업·이미지 자산 번호를 로컬에 기한 없이 보관하며 이미지 URL은 저장하지 않는다. 로컬 기록이나 알림 목록이 없어도 `outfitPreviewForItems(selectedItemIds, style)`가 소유한 보유 옷을 검증하고 ImageAsset의 생성 입력 메타데이터로 최신 동일 조합·스타일 이미지를 조회한다. 반환 `CompletedOutfitPreview`는 이미지 정보와 nullable `jobId`, `createdAt`을 담는다. 알림 확인·목록 10개 제한·AiPreviewJob의 정리 TTL과 이미지 보관·재조회는 독립적이다.

플래너 상세는 복귀·새로고침 후 ‘AI 룩북 보기’로 완료 이미지를 연다. `completedPreview`는 조회한 완료 이미지, `hasCompletedPreview`는 복원할 완료 포인터, `isRestoringCompleted`는 영속 조회 또는 이미지 조회 중 여부다. 일시 오류는 `restoreCompletedAsync`로 조회만 재시도하고, 삭제·소유권 거절이 확정되면 포인터를 해제한다. 로컬 기록 없이 영속 조회가 실패하면 `isCompletedLookupError`로 새 생성 대신 조회 재시도를 표시한다. 새 생성이나 사용권 차감으로 자동 전환하지 않는다.

완료 이미지를 조회해도 날짜 상세의 코디북 버튼은 저장된 날짜 코디를 기준으로 표시한다. 날짜에 연결되지 않은 이미지는 미리보기에서 ‘이 날짜에 저장’을 선택하면 연결한다.

코디 맞춰보기·코디 상세·오늘 추천에서 진행 팝업을 닫아도 현재 화면의 같은 작업을 ‘진행 상태 보기’로 다시 열 수 있다. 완료된 이미지는 ‘AI 룩북 보기’로 연다. 저장된 룩북의 ‘AI 룩북 다시 만들기’도 같은 조합의 진행 작업을 확인할 수 있으면 새 요청 없이 해당 작업을 조회한다. 원피스 단독을 포함한 완성 코디에서 조회하며, 서버는 해당 옷의 소유권과 구성 조건을 확인한다. 기존 결과 보기와 조회 재시도는 사용권을 요구하지 않고, 사용자가 ‘다시 만들기’를 선택한 경우에만 새 생성 흐름을 실행한다.

룩북은 [Cloud Tasks](development.md#룩북-cloud-tasks)로만 실행한다. 큐 설정을 확인하고 사용권을 예약한 뒤 [전달 모듈](../../apps/api/src/features/outfit/preview-dispatch.ts)이 작업 ID를 전송한다. [내부 경로](../../apps/api/src/features/outfit/preview-task-routes.ts)는 요청한 ID의 대기 작업만 확보하고 기존 실행기·저장·정산·알림 처리를 기다린다. 다른 워커가 처리 중이거나 이미 종료된 작업은 204, 실행 자리 부족이나 재대기 유예 중에는 503을 반환한다.

복구는 제공자 요청 여부와 저장된 결과에 따라 달라진다. 저장된 이미지는 기존 결과로 완료할 수 있고, 요청 전 중단 작업은 재대기할 수 있다. 요청 후 결과를 확인할 수 없는 작업은 `interrupted`로 남아 자동 재과금을 막는다.

결과 확인 처리는 작업 목록에서 숨기는 동작이며 이미지 생성·삭제와 별개다. 완료·실패 안내에서 닫기나 ‘나중에 보기’를 누르면 계정·작업 번호를 기기에 24시간 기록하고 서버에 확인을 보낸다. 전송이 실패해도 앱을 다시 열 때 같은 안내를 숨기고, 서버 목록에 작업이 남아 있으면 확인을 다시 보낸다. 전경에서 이미 본 이미지의 늦은 완료 알림도 확인 처리한다. 전경의 완료 팝업은 웹 공통 UI가, 기기 알림은 `apps/api/src/features/push`와 네이티브 알림 코드가 연결한다.

저장된 코디와 동일한 구성으로 코디북 상세에서 새 작업을 접수하면 `StartOutfitPreviewInput.sourceOutfitId`를 전달한다. 서버가 코디 소유권과 조합·스타일을 확인한 뒤 작업에 저장한다. 완료 팝업과 푸시는 해당 코디 상세에서 작업의 이미지 자산을 열고, 사용자가 저장을 선택할 때 기존 코디에 반영한다. 생성 이후 구성이나 스타일이 달라진 경우에는 이미지만 볼 수 있다. 출발 코디가 없는 작업과 이전 작업은 기존 복원 경로를 사용한다.

실패·중단 상태와 예약 사용권 반환은 서버에서 같은 트랜잭션으로 처리한다. 웹은 기존 작업 조회가 끝나거나 작업 목록에서 새 실패·중단을 확인하면 공용 지갑 잔액을 다시 읽는다. 실패 팝업의 ‘코디 열기’는 선택한 옷과 실패 화면을 복원하며, 사용자가 ‘다시 만들기’를 눌러 새 작업을 접수한다.

워커는 선택한 모든 옷의 소유권과 구성을 검증한다. 목 아래만 보여 주는 룩북에서 모자·비니·안경 등은 [공통 분류](../../packages/types/src/outfitItems.js)에 따라 생성용 사진·실측 도식·프롬프트에서 제외한다. 작업과 저장된 코디에는 전체 선택 ID를 유지하고, 미리보기와 저장된 룩북에서 이 소품을 옷장 사진으로 따로 보여 준다. 코디북의 AI 화보에는 이 소품의 사진만 작게 표시한다. 완료 알림으로 열면 생성 당시 ID에 맞는 소품만 보여 주고 현재 코디로 대체하지 않는다. 가방·머플러 등은 착용 이미지에 포함한다.

워커는 생성에 사용할 HTTPS 사진 URL을 이미지 편집 API의 `images` 배열에 선택 순서대로 전달한다. 이미지 제공자가 사진 본문을 직접 읽는다. 공통 어깨선 실측 도식은 서버에서 PNG로 그려 데이터 URL로 붙인다. 이전 룩북은 `HEAD`로 접근 가능 여부를 확인해 마지막 참조로 넣고, 접근할 수 없으면 다음 구도 지침만 사용한다. 실패 로그에는 작업 ID·실패 단계·오류 분류를 기록한다.

앱에서 새로 요청한 `gpt-image-2` 룩북은 768×1152 JPEG(`output_compression=92`, `quality=medium`)로 생성한다. 워커 환경에 `LOOKBOOK_OUTPUT_MODE=original`을 지정하면 1024×1536 PNG로 돌아간다. 다른 모델과 합성 평가에는 기존 PNG 규격을 유지한다. 기존 이미지와 같은 작업의 재접수는 재생성하지 않는다.

성공 로그는 작업 ID로 연결한다. `[preview-job] image stored`의 `queueMs`는 등록부터 해당 처리 시도까지의 누적 시간, `prepareMs`는 실행기 진입과 사진 준비, `generationMs`는 생성 요청부터 응답 처리까지, `storageMs`는 디코딩부터 Cloudflare 업로드와 DB 자산 저장까지다. `[preview-job] image uploaded`의 `uploadMs`는 `storageMs`에 포함되며 `bytes`는 업로드한 파일 크기다. 작업 완료 처리·푸시·기기 표시 시간은 포함하지 않는다.

룩북 이미지 API의 요청 전송부터 응답 본문까지 최대 4분을 기다린다. 기한에 도달하면 `AI_TIMEOUT`을 저장하고 유료 생성 요청을 자동 재전송하지 않는다.

접수 뒤 일시적으로 상태를 읽지 못하면 서버의 같은 작업을 다시 조회한다. 완료 푸시를 누르면 네이티브가 앱 활성화와 웹뷰 준비를 기다린 뒤 해당 자산 경로를 전달한다. 이전 진행·실패 화면에는 완료 이미지 조회 상태를 표시하고, 알림의 자산 번호로 이미지를 읽는다. 조회 실패에는 이미지 조회만 재시도할 수 있으며, 이미지를 표시한 뒤 완료 알림과 같은 조합의 이전 실패 알림을 확인 처리한다.

기기에서 받는 AI 작업 완료·실패 알림은 계정의 `completionPushEnabled`를 발송 시 확인한다. 기본 ON이며 알림 설정에서 끌 수 있다. 이 선택은 앱 안의 진행·결과·완료 팝업, 작업 큐와 사용권 정산에 영향을 주지 않는다.

## 체형·옷 기장 보존

생성은 최신 신체 프로필·선택한 옷의 실측과 이미지를 참고하며 실측 수준의 피팅을 보장하지 않는다. 프로필 변경은 과거 이미지를 바꾸지 않는다. 프롬프트·레이어 보조 도식·합성 평가를 수정할 때만 [룩북 체형과 기장](lookbook-proportions.md)을 읽는다.

## 이미지 보관·교체·정리 배치

회원탈퇴는 보관 삭제와 다르다. `features/user/account-deletion.repository.ts`가 해당 계정의 모든 사진·참조를 삭제하면서 Cloudflare 파일 번호만 독립 `AccountImageCleanup` 큐에 함께 저장한다. 사용자·원본 파일명·사진 URL은 큐에 보관하지 않는다. 서버 시작 시 컬렉션과 조회 인덱스를 준비하고 `account-image-cleanup.worker.ts`가 파일 한 건씩 임대해 CF 삭제 후 큐를 지운다. 404는 성공으로 처리하며 CF·DB 실패는 1분 후 재시도하고 서버 재시작 뒤에도 이어간다. 회원탈퇴의 성공은 계정 데이터 삭제와 정리 접수가 커밋된 상태이며, 원격 파일 정리는 worker가 완료한다. 이미지 생성·업로드가 탈퇴와 겹치면 `imageRepository.create`의 계정 잠금·존재 확인으로 재저장을 거절하고 방금 업로드한 파일을 회수한다. 이 회수도 실패하면 같은 영속 큐에 남긴다.

생성 결과에는 1시간 조회 제한을 두지 않는다. 파일과 레코드가 남아 있고 삭제 중이 아니면 예전 `temporary` 결과도 조회·복구할 수 있다. `retention: permanent`, `expiresAt: null`은 시간 경과만으로 조회를 막지 않는다는 뜻이며, 참조 없는 이미지를 무조건 보존하는 뜻이 아니다. 코디북 또는 살아 있는 플래너 코디에서 사용하는 이미지는 보관하고, 미저장 고아는 생성 후 24시간이 지나면 배치 삭제 대상이 된다.

[outfit-preview-storage.ts](../../apps/api/src/features/outfit/outfit-preview-storage.ts)는 저장할 코디와 생성 자산의 옷 구성을 비교하고 같은 자산 번호를 재사용한다. 웹은 `OutfitPreviewImageInput`에 `assetId` 또는 `imageBase64` 중 하나와 모델·형식만 전달하며 조회 URL을 입력에 섞지 않는다. 새 이미지로 저장하면 이전 generation 연결을 교체하고, 옷 구성만 변경한 경우에는 기존 이미지 연결을 해제한다. 날짜 코디는 별도 행으로 복사하면서 같은 이미지 자산 번호를 재사용한다. 플래너에서 코디북으로 저장할 때 원본을 승격·병합하지 않으며 이미 있는 코디북의 사진도 자동 교체하지 않는다. 새 저장 실패에는 기존 연결·파일을 유지한다. 저장 실패한 새 결과는 즉시 삭제하지 않고 24시간 고아 정리에 맡긴다.

코디 만들기의 저장 확인 화면에서 스타일 분류를 여러 번 바꿔도 완성한 AI 이미지와 자산 번호를 유지해 함께 저장한다. 생성 이미지는 같은 옷 조합 안에서 새 스타일 키로 옮기며, 옷 구성을 바꾸면 기존처럼 무효화한다.

교체·코디 삭제의 커밋이 성공한 뒤 이전 AI 생성 자산을 정리한다. 다른 코디·플래너·옷 사진 또는 진행·복구 중인 생성 작업이 사용하면 삭제하지 않는다. 생성 이미지의 새 연결과 삭제 claim은 같은 ImageAsset 행을 같은 DB 트랜잭션 안에서 써 경합을 막는다. 플래너 신규 복사·배정·일정 이동에도 이 잠금을 사용한다. 코디북에서 교체·삭제한 사진을 날짜 복사본이 사용 중이면 과거 기록의 이미지로 계속 보관한다. 플래너 어디에도 배정되지 않은 숨은 `plannerOnly` 코디의 generation은 고아 claim 안에서 해제한다.

삭제는 `deleting` 상태와 임대 시각을 기록한 뒤 Cloudflare → DB 순서로 진행한다. CF 삭제 실패 또는 DB 정리 실패에는 기록과 재시도 시각을 남기고, 다음 배치가 다시 시도한다. CF의 이미 없는 파일(404)은 삭제 완료로 취급한다. 삭제 중 이미지는 새 코디에 연결할 수 없다. 삭제 확정 응답은 웹의 해당 계정·자산 포인터와 이전 URL 캐시도 정리한다.

삭제된 옷의 원본·누끼 사진은 [archived-wardrobe-image-cleanup.repository.ts](../../apps/api/src/features/image/archived-wardrobe-image-cleanup.repository.ts)가 정리한다. 사진에 연결된 모든 옷이 보관 삭제 상태이고 살아 있는 코디북·플래너 날짜·대기/진행 중 AI 작업에서 쓰지 않을 때만 후보가 된다. 공유 사진을 다른 옷이 쓰거나 다른 계정의 연결·generation 연결이 있으면 보존한다. 옷 행은 남기고 CF 삭제 성공 후 사진 연결과 자산만 같은 트랜잭션에서 해제한다. CF·DB 실패는 삭제 중 상태와 재시도 시각을 남긴다. 어느 날짜에도 배정되지 않은 숨은 `plannerOnly` 구성은 보존 근거로 세지 않는다.

[wardrobe-image-lifecycle.ts](../../apps/api/src/features/wardrobe/wardrobe-image-lifecycle.ts)는 새 옷·코디·플래너 복사/이동·AI 예약과 정리 claim이 같은 `AiLease` 전용 잠금 키를 쓰게 한다. 잠금은 해당 연결 저장과 같은 트랜잭션 안에서 잡고 삭제 중 사진의 새 연결을 거절한다. 원본 옷·사진의 수정 시각을 잠금 용도로 바꾸지 않아 AI fingerprint가 달라지지 않는다. 삭제된 옷은 기존 살아 있는 기록을 복사·이동할 때만 재사용하고, 정리 후 숨은 고아 코디를 통한 재연결은 거절한다.

DB에 기록이 있는 고아·삭제 옷 사진 정리 명령은 루트에서 `pnpm api:cleanup:outfit-previews --limit=100`이다. 기본은 후보 조회뿐이며 실제 삭제는 `pnpm api:cleanup:outfit-previews --execute --limit=100`으로 실행한다. [image-cleanup.batch.ts](../../apps/api/src/features/image/image-cleanup.batch.ts)는 두 종류의 후보를 생성 시각·ID순으로 합쳐 전체 `--limit` 안에서 처리하므로 AI 후보가 많아도 더 오래된 옷 사진이 밀리지 않는다. 미저장 AI 결과에만 생성 후 24시간 기준을 적용하며, 삭제된 옷 사진은 현재 사용 여부로 판단한다. 각 claim에서 참조·작업을 재검사하므로 실행 시 실제 삭제 건수는 줄어들 수 있다.

DB 기록 자체가 없는 원격 고아는 별도 `pnpm api:cleanup:cloudflare-orphans --limit=100 --max-pages=10`으로 확인한다. `--execute`가 있어야 삭제한다. [Cloudflare V2 목록 API](https://developers.cloudflare.com/api/resources/images/subresources/v2/methods/list/)의 앱 생성 메타데이터·업로드 시각으로 소유 범위를 좁히며, 24시간이 지났고 어떤 ImageAsset 기록도 없고 같은 계정에 진행 중 생성 작업도 없는 파일만 대상이다. 실제 삭제 전 unique Cloudflare ID를 가진 `deleting` 기록을 원자 생성해 뒤늦은 저장을 막으며, CF·DB 삭제 실패는 DB 배치 재시도에 합류한다. 이 원격 정리 기록은 재시도할 때도 같은 계정의 진행 작업을 보호한다. 이 명령은 기존 CF 인증 환경 변수를 사용하고 실제 계정 조회 권한이 필요하다. [cloudflare-orphan-cleanup.batch.ts](../../apps/api/src/features/image/cloudflare-orphan-cleanup.batch.ts)는 `CF_ACCOUNT`별 `CloudflareCleanupCursor`를 읽고 성공한 삭제 실행 뒤에만 다음 페이지를 저장한다. 페이지 끝에서는 처음으로 순환하고, 삭제 한도에 닿은 페이지는 다시 읽어 남은 후보를 건너뛰지 않는다. 조회 전용·삭제 실패·반복 토큰에는 진행점을 바꾸지 않으며 revision 비교로 겹친 배치의 오래된 완료를 거절한다. 진행점은 DB에 있으므로 Cloud Run Job의 프로세스가 바뀌어도 이어간다.

두 명령 모두 API의 `tsx src/cli/...` 스크립트로 실행된다. 저장소에는 자동 실행 스케줄이 등록되어 있지 않으므로 운영 배치 실행 시각·환경 설정은 별도 등록해야 한다. 실제 운영 파일 삭제는 코드 검증에 포함하지 않는다.

## 실행기와 사용권

[shared-ai-executor.ts](../../apps/api/src/lib/ai/shared-ai-executor.ts)는 서버 간 결과 캐시·중복 실행·실행량·동시 작업 슬롯을 관리한다. [ai-storage.ts](../../apps/api/src/lib/ai/ai-storage.ts)는 컬렉션·TTL 인덱스와 트랜잭션을 준비한다. 트랜잭션 충돌 재시도와 외부 AI 요청은 분리되어 있다.

사용자의 추천·미리보기는 공통 AI 지갑을 사용한다. 최대 보유량·시간 충전은 [ai-credit-wallet-policy.ts](../../apps/api/src/features/preview-credits/ai-credit-wallet-policy.ts), 지갑 변경은 같은 폴더의 `ai-credit-wallet.repository.ts`에 있다. 이전 날짜별 예약·보상 데이터와 추천 결과의 날짜 키도 남아 있지만 공통 지갑의 시간 충전은 날짜 리셋과 별개다.

추천 예약·결과 재사용·실패 반환은 `recommendation-credit.service.ts`와 저장소가, 미리보기 예약·완료·실패 반환은 작업 저장소가 처리한다. 웹의 [requireAiCredit.ts](../../apps/web/src/features/lookbook/api/requireAiCredit.ts)는 실행 전에 잔액을 확인할 뿐 직접 차감하지 않는다.

## 광고 보상과 테스트 충전

네이티브는 서버가 발급한 광고 세션을 다시 조회한다. 운영 보상은 [admob.routes.ts](../../apps/api/src/features/preview-credits/admob.routes.ts)의 공개 SSV 주소에서 서명·광고 단위·세션·거래 정보를 검증한 뒤 지급한다. 클라이언트의 시청 완료와 서버의 지급 완료는 별개다.

[preview-credit.service.ts](../../apps/api/src/features/preview-credits/preview-credit.service.ts)는 테스트 보상과 개발용 지갑 충전을 제공하며 운영 환경에서는 거절한다. 로컬은 테스트 광고를 기본으로 사용한다. Cloud Run에서는 `K_SERVICE=wearroom-api-dev`와 `ADMOB_REWARD_MODE=test`가 함께 충족될 때 테스트 광고를 허용한다.

## 관련 검사

API의 `image-permanent-preview.test.ts`, `image-orphan-cleanup.test.ts`, `image-remote-tombstone-guard.test.ts`, `cloudflare-orphan-cleanup.service.test.ts`, `cloudflare-orphan-cleanup.batch.test.ts`, `outfit-preview-storage.test.ts`, `outfit-image-replacement.test.ts`, `planner-image-reference.test.ts`, `preview-result.service.test.ts`와 웹의 완료 포인터·캐시·복원 검사가 관련된다. E2E에는 `tests/planner-preview-progress.spec.ts`, `tests/preview-job-recovery.spec.ts`, `tests/preview-credits.spec.ts`, `tests/recommendation-credits.spec.ts`가 있다. 실제 이미지 DB 통합 검사의 전용 DB·독립 프로세스 조건은 [통합 검사 표](development.md#단위-테스트와-통합-테스트)에 모아 둔다.

삭제 옷 사진은 `archived-wardrobe-image-cleanup.test.ts`, `image-cleanup.batch.test.ts`, `wardrobe-image-lifecycle.test.ts`, `wardrobe-reference-guards.test.ts`와 실제 DB의 `archived-wardrobe-image-cleanup.integration.test.ts`로 검사한다. 실제 공유 사진 연결·정리의 잠금 경합, 실패 후 재시도, 과거 착용 보존과 원본 수정 시각 불변을 확인한다.

서비스 메서드를 대체하는 단위 검사와 실제 DB 잠금·정산을 확인하는 통합 검사는 범위가 다르다. DB 격리 조건·실제 AI 검사 구분은 [개발과 검증](development.md#단위-테스트와-통합-테스트)에 있다.
