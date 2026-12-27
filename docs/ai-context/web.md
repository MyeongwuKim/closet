# 웹 맥락

## 화면과 라우팅

`apps/web`은 React·Vite·Tailwind 기반이다. [router.tsx](../../apps/web/src/app/router.tsx)의 주요 경로는 `/plan`, `/closet`, `/lookbook`, `/settings`다. `/recommend`와 `/profile`에는 호환용 이동 경로가 남아 있다. 브라우저에서는 browser router, 네이티브 런타임에서는 hash router를 사용한다.

로그인 경로 바깥의 주요 화면은 `RequireAuth`와 [AppLayout.tsx](../../apps/web/src/components/layout/AppLayout.tsx)를 거친다. 보호된 화면에서 로그인으로 이동할 때는 경로와 쿼리, 해시를 함께 전달한다. 로그인 후에는 앱 내부 경로로 복귀하고 유효한 경로가 없으면 `/plan`을 연다. AppLayout은 헤더·탭·화면 Outlet·스크롤 복원과 날씨 지역 동기화를 연결한다. 상세·작성·설정 하위 경로에서는 하단 탭이 숨겨진다.

화면은 `apps/web/src/features/*/pages`, 관련 UI·Hook·API 함수는 같은 기능 폴더에 있다. 공통 스타일은 `apps/web/src/index.css`, 공통 레이아웃은 `apps/web/src/components/layout`에 있다.

## Wearroom Color Lab 시각 규칙

오늘 입을 옷을 결정하는 플래너가 중심이다. 브랜드와 종이색 캔버스 `#f8f5ef`는 유지하며 짙은 녹색 `#25352b`, 선택 라임 `#d9f578`, 라벤더·하늘색 면으로 조작 영역을 구분한다. 실제 옷 사진은 중립색 `#f0f1eb` 배경에 표시한다. 공통 색상 토큰은 `index.css`, 화면별 조합은 `styles/color-lab.css`, 네이티브 팔레트는 `wearroomTheme.ts`에 있다.

- 세 플래너 보기의 공통 날씨·보기 전환은 같은 상단 위치에 배치한다. 주간 편집은 공통 상단에서 분리해 날짜 목록의 배정 현황과 함께 표시하고, 코드·데이터 로딩 중에도 같은 영역을 확보한다. 일간은 날짜별 착장 전체를 한 장에 담는 갤러리로 전날·다음 날을 미리 조회하고, 한 장을 스와이프하거나 옆 날짜를 누르면 선택 날짜 URL과 착장이 함께 바뀐다. 주 날짜 스트립과 옷·코디북 탐색 갤러리는 일간에 두지 않는다. 미배정 날짜에만 카드 안에 코디 선택과 오늘 추천을 표시하고, 배정한 날짜는 카드 안에서 실제 착용 확인과 변경을 처리한다. 양옆 카드에 유리 효과의 날짜 탐색 화살표를 붙이고, 갤러리 하단 오른쪽에는 모든 날짜의 기온별 착용 코디 입구를 고정해 선택일 기준의 착용 목록 시트를 직접 연다. 오늘이 아닌 날짜에는 선택 카드의 날짜 제목 오른쪽에 오늘 복귀 버튼을 두고, 오늘은 같은 위치에 오늘 배지를 표시한다. 갤러리 하단은 기온별 착용 코디 입구만 유지한다. 주요 탭은 경로와 Suspense fallback을 먼저 커밋하고 첫 화면 모듈은 다음 페인트부터 읽는다. 주간은 날짜 표지·코디명·착용 상태와 중립색 사진 필름 스트립을 나란히 배치한 일곱 날짜의 타임라인이다. 높이 780px 이상에서는 오늘 행을 더 크게 배치하고, 모바일에서는 오늘의 캡션 아래에 넓은 사진 영역을 둔다. 미배정은 점선 사진 영역으로 표시하며 네 벌을 초과하면 남은 옷 수를 표시한다. 동일 행 구조를 드래그 미리보기와 주간 조회 스켈레톤에서 재사용한다. 기존 날짜 상세와 드래그 동작은 유지한다. 주간 편집은 스크롤 밖에 고정한 요일 선택 영역과 코디 그리드를 사용하며 여러 날짜의 변경을 모아서 저장한다. 월간은 짙은 월 현황 표지에 해당 월의 코디 배정일·실제 착용 완료일 수를 표시하고, 날짜별 두 옷의 사진·코디명·전체 개수를 사진 아카이브처럼 배치한다. 전후 달의 날짜는 현황 집계에서 제외한다. 오늘 날짜는 녹색 선택 면과 날짜 표시로 강조하고 5주 이하의 현재 월은 높이가 충분하면 오늘의 코디 미리보기 스트립도 표시한다. 코디북에서 날짜를 선택하는 달력 팝업의 구조·동작은 유지한다. 날짜 배정·드래그·착용 기록과 추천 진입은 유지한다. 옷장은 첫 아이템이 큰 사진 카탈로그, 코디북은 가로 표지와 작은 룩이 이어지는 편집형 지면, 설정은 프로필 카드·옷장 관리 타일·앱 설정 행으로 구성한다.
- 모바일 탭에는 React Bits의 반투명 glass Pill Nav를 사용한다. 동일 폭 탭은 JS 스프링의 프레임별 너비·클립 재계산 대신 transform 합성 레이어로 선택 표시를 이동해 첫 화면 모듈 평가와 분리한다. 옷장·코디북 목록은 도크 뒤까지 스크롤하고 하단 여백을 확보한다. 투명도 감소·대비 강화나 blur 미지원에서는 불투명한 배경으로 대체한다. 저장된 추천 기록의 선택적 카드 보기에는 Stack을 사용한다. 공식 소스의 고정 리비전 `249231e58bac4a16e209634509ace340beab6e6e`에서 가져와 `components/react-bits`에 라이선스와 출처를 보존했다. Stack은 Motion을 사용하고 기록 카드 보기에서만 지연 로드한다. 카드 넘기기는 기존 기록만 사용하며 추천 요청이나 사용권 차감을 실행하지 않는다. `@animateicons/react`의 개별 Lucide 아이콘은 날씨 코드별 표시와 검색·추가·필터·추천·추천 기록·기간 이동의 짧은 조작 모션에 사용한다. 날씨 조회·추천 및 버튼 동작은 변경하지 않는다. 추천 시작·계절 선택·조회 대기 단계는 결과보다 작은 시트를 사용하며 스크롤과 하단 조작을 유지한다.
- 기존 라우터 링크, `aria-current`, `aria-pressed`, 선택 컨트롤의 방향키·Home·End, 44px 조작 영역과 동작 줄이기를 유지한다. 기록은 기존 목록 보기와 다음 카드 버튼도 제공한다. 실제 목록과 로딩 카드는 동일한 배치를 사용한다.
- 화면 검사는 `tests/editorial-layout.spec.ts`, `tests/studio-design.spec.ts`, `tests/catalog-loading.spec.ts`, `tests/plan-overview-layout.spec.ts`를 참고한다. 등록·저장·추천 규칙·인증과 네이티브 브리지 계약은 변경하지 않는다.

## 화면 조작과 문구

화면의 안내·완료·오류는 해요체, 사용자에게 필요한 조작은 `골라주세요`·`입력해주세요`처럼 짧은 요청으로 쓴다. 버튼은 대상과 동작을 짧게 표시한다. 옷 조합은 `코디`, 저장 목록은 `코디북`, 생성 사진은 `AI 룩북`, 공통 잔액은 `AI 사용권`으로 통일한다. 표지 번호의 `LOOK` 같은 시각 요소는 유지하되 조작 안내에는 영어 `Look`을 섞지 않는다. 로딩 문구는 실제로 확인할 수 있는 작업만 설명하며 임의로 조명·실루엣 등을 처리 중이라고 표시하지 않는다. 화면에 전달하는 API·네이티브 오류 문구도 같은 기준을 따른다. 팝업 배경과 오류색은 `ink`·`danger` 토큰을 사용하고 주요 제목은 공통 제목과 같은 600 굵기를 따른다.

옷장의 계절·카테고리는 상단에 유지하고 큰 페이지 제목은 시각적으로 숨긴다. 개수·세부 종류 팝오버·검색·필터·추가 도구를 목록 바로 위에 둔다. 대분류를 유지한 채 세부 종류를 바꾸도록 대분류 전용 필터 옵션과 실제 세부 종류의 색상·태그 옵션을 구분해 조회한다. `ClosetMasonryGrid`는 조회 순서를 유지하며 실제 카드 높이로 짧은 열에 배치한다. 계절 변경은 URL에 즉시 반영하고 이전 결과(placeholder)는 흐리게 표시하며 조작을 막는다. 새 결과가 준비되면 마지막 확정 레이아웃의 옷 ID와 위치를 비교해 유지된 카드만 이동시키고 새 카드에는 짧은 등장 효과를 준다. 코디북도 계절 전환을 즉시 적용하고 동일한 카드 재배치 방식으로 보여준다. `ClosetItemFocus`는 현재 조회된 옷 범위에서 빠른 보기·선택·기존 상세 경로를 연결한다. `ClosetFilters`는 정렬을 한 줄에, 색상·브랜드·태그를 탭 하나의 영역에 표시해 직접 복수 선택한다. 브랜드 관리·삭제는 기존 관리 Hook과 확인창을 재사용한다. 같은 항목의 여러 값은 OR, 다른 항목은 AND로 API에 전달하며 브랜드를 선택하지 않으면 브랜드에 관계없이 조회한다. 기존 URL의 미지정 조건은 해제할 수 있다.

옷장 필터 서랍은 화면 높이에 맞춘 고정 높이를 사용하고, 선택한 조건이 있을 때만 하단 버튼 위에 칩을 표시한다. 탭·선택·검색 결과에 따라 서랍과 탭·하단 버튼이 움직이지 않으며 긴 선택지 영역만 내부에서 스크롤한다. 코디북도 개수 옆 검색·필터·추가 순서로 배치하며 `LookbookFilters`에서 AI 룩북 보기·정렬·단일 색상을 고른다. 계절·스타일은 고정 상단의 공용 계절 필터와 선택창으로 제공한다. 보기 옵션은 URL에 유지하며 필터 초기화로 바꾸지 않는다. `OutfitFilterControls`는 표시할 세부 도구가 없으면 빈 도구 행을 만들지 않으며 플래너의 코디 선택에서도 사용한다. 위치·선택·초기화 회귀 검사는 `tests/lookbook-filters.spec.ts`다.

코디북의 기본 Masonry와 화보 모드는 같은 조회 결과·필터·AI 이미지 보기 옵션을 공유한다. 스타일 필터 옆 목록·화보 전환으로 같은 화면의 콘텐츠만 바꾸며, 화보 덱은 선택한 코디 ID를 유지해 좌우로 탐색한다. 화보 높이는 실제 목록 영역의 가용 높이에 맞추고 작은 화면에는 필요한 경우에만 세로 스크롤을 허용한다. 앞장과 인접 지면은 합성 변환으로 움직이고, 상세·플래너 날짜 배정은 기존 다이얼로그에 연결한다. 페이지 추가 조회는 기존 쿼리를 사용한다. 착용 기록 조건에서는 기존 읽기 전용 목록을 유지한다.

옷장·코디북·플래너 코디 선택은 공통 검색 버튼과 필터 버튼·서랍·정렬 UI를 사용한다. 코디 선택은 코디북과 같은 `LookbookFilters`의 정렬·색상 조건을 목록에 적용한다. 옷장의 다중 조건과 브랜드 관리, 코디북의 보기 설정은 각각 해당 화면이 관리한다.

세부 선택은 `color`·`brand`·`tag` 반복 URL 파라미터와 `unbranded=1`로 순서를 보존한다. `wardrobeFilters.ts`는 기존 단일 값 URL도 읽고, `ClosetFilterSelection`은 고른 순서대로 칩을 한 줄에 쌓아 가로 스크롤한다. 새 조건은 오른쪽 끝에 붙이고 칩을 다시 누르면 그 조건만 해제한다. 서랍 초기화는 계절·카테고리·검색어를 유지한다.

옷장·코디북의 상단 조작부는 목록 개수를 받기 전부터 표시한다. `TabRouteSkeleton`은 실제 필터 높이와 `WardrobeCabinet`을 재사용해 코드 로딩 → 필터 조회 → 목록 조회 사이에도 카드 위치를 유지한다. 선택 칩·옷장 검색·태그 결과 안내와 재발견 진입 버튼 공간도 로딩 때 확보한다. 회귀 검사는 `tests/catalog-loading.spec.ts`, 서랍 조건·초점·복원 검사는 `tests/closet-filters.spec.ts`, 복수 선택·칩 순서·가로 스크롤·브랜드 삭제 검사는 `tests/closet-multifilters.spec.ts`다.

오늘 추천의 문장 검색은 `matchRequest.ts`에서 색상·옷 종류·상품명을 대조한다. 검색어를 수정해도 선택한 옷이 후보에 남아 있으면 선택을 유지한다. Tab은 맨 위 대화상자 안에서 순환하고 닫으면 해당 창을 연 버튼으로 포커스가 돌아간다. 원문은 기기에만 두고 확인한 기준 옷 ID와 `includeAlternatives`를 보낸다. 등록 계절 중 대상 날짜의 계절을 우선하고 없으면 첫 등록 계절을 쓴다. 각 코디는 개별 기록으로 저장하며 화면에서 선택을 바꿀 때 API를 호출하지 않는다.

코디 만들기와 오늘 추천은 코디북 저장 화면을 공유한다. 코디 만들기에서 옷을 고른 뒤 화면을 닫거나 뒤로 가면 `useOutfitComposerLeaveGuard`가 초안 폐기를 확인한다. 저장 완료 후 복귀하거나 같은 조합의 기존 코디를 열 때는 확인을 생략한다. AI 추천은 선택한 날짜를 먼저 저장한 뒤 같은 옷 조합이 코디북에 없을 때만 추가 여부를 묻는다. 추가를 고르면 이름과 추천 계절을 미리 채운 코디 정보 입력창을 열며, 여기서 수정한 정보는 새 코디북 기록에만 적용한다. 일반 코디 만들기에서 같은 옷 조합을 찾으면 `/lookbook?outfit=<id>`의 기존 코디 상세로 연결한다. 코디북은 목록에 없을 때도 해당 ID를 조회한다. 코디 상세에서 옷을 추가·교체한 뒤 변경사항을 저장하면 기존 코디에 반영할지 새 코디로 저장할지 고른다. 이름·스타일·계절만 바꾸면 기존 코디에 반영한다. 플래너에서 직접 구성할 때도 `스타일 · 계절 설정`으로 같은 입력 화면을 연다.

빈 날짜 상세는 `OutfitEmptyState`의 공통 옷걸이 보드와 코디 선택·직접 구성 버튼을 사용한다. 코디북 선택 버튼은 빈 날짜에서만 헤더 대신 보드 안에 표시한다. 일간·주간·월간의 미배정 날짜 직접 구성과 옷장·코디북에서 시작하는 새 코디는 모두 `OutfitComposerPage`의 같은 착장 보드·빠른 선택 스튜디오를 사용한다. 빈 날짜 상세에서 만들기를 시작하면 저장 또는 종료 뒤 해당 날짜 상세로 돌아온다. 기존 기록의 수정은 `OutfitSlotEditor`가 같은 착장 보드와 빠른 선택을 제공하고 기존 칸의 다중 선택 확인 및 변경사항 저장을 유지한다.

`OutfitDetailModal`은 기본 보기와 편집을 구분한다. `OutfitReadView`는 저장된 옷만 사진·이름으로 표시하고, `OutfitDetailHeader`는 보기의 삭제와 편집의 취소·정보 수정을 나눈다. `코디 수정`을 눌러야 슬롯을 교체할 수 있으며, 취소하면 구성·이름·스타일·계절 초안을 버리고 저장하면 보기로 돌아간다. AI 이미지 보기·생성은 기본 보기에서 기존 사용권·복원 경로를 사용한다. 관련 회귀는 `tests/lookbook.spec.ts`, 삭제 옷과 과거 날짜 보존은 `tests/lookbook-archived-items.spec.ts`다.

월간 달력은 모바일에도 12px 코디명과 전체 아이템 수를 표시한다. 6주 달력이 들어가는 높이를 유지하고 짧은 영역에서는 달력 안을 스크롤한다. 긴 코디명은 모바일에서 줄이고 전체 이름은 날짜 링크의 접근성 이름과 상세에 유지한다. `tests/planner-month-outfit.spec.ts`가 날짜 배정·복귀와 캡션·개수를 확인한다.

AI 룩북 프로필은 기존 스타일 프로필 경로를 유지한다. 성별·체형은 필수, 키·몸무게·상세 치수·선호 핏은 선택으로 표시한다. SVG 예시는 선택 체형을 기본으로 유효한 키·상세 치수의 상대적 비율을 제한해 표시한다. 체중으로 치수를 역산하지 않으며 범위 밖 치수는 기본값을 사용한다. 실제 인체·착용 결과를 예측하지 않고 저장값과 검증은 기존대로 유지한다. 상세 치수는 기본으로 접고 입력한 항목 수와 측정 안내를 제공한다. 하나의 전체 실루엣은 입력 폼과 같은 스크롤 영역에 배치한다. 모바일 상단·넓은 화면 좌측의 미리보기는 스크롤과 상세 치수 펼침에 따라 고정·축소하지 않는다. 상세 치수는 해당 위치를 강조한 고정 도식, 설명, 입력란을 한 행에 배치하며 포커스 시 높이를 바꾸지 않는다. 접어도 값을 지우지 않으며 숫자 범위 검증에 실패하면 펼친다. 제출하지 않은 변경은 일반 화면 이동 시 폐기 확인을 거치며 세션 종료와 진행 중인 저장 요청의 이동은 막지 않는다. 저장 입력과 세션 변경 방어는 기존 경로를 유지한다. 회귀는 `tests/account-settings.spec.ts`다.

설정 목록은 AI 룩북 프로필과 옷장 관리·알림 및 환경·계정 및 앱 그룹으로 구성하고 ‘계정 관리’(`/settings/account`)에서 로그인 정보·로그아웃·회원탈퇴를 제공한다. `useAccountInfoQuery`는 `myAccount`로 본인의 이름·로그인 ID·이메일을 읽는다. 회원탈퇴는 `AccountDeletionDialog`에서 삭제 범위·복구 불가를 확인한 뒤 `useDeleteAccountMutation`으로 서버에 요청한다. 성공한 현재 세션만 토큰·네이티브 인증·Query·옷장·코디북·플래너·스타일 프로필을 비우고 로그인으로 이동한다. 실패 시 계정·인증을 유지하며 재시도할 수 있고, 계정이 바뀐 늦은 응답은 새 세션을 지우지 않는다. 확인창은 초점 순환·Escape·초점 복귀·처리 중 중복 방지를 자체 처리한다. 하단 탭이 있는 설정 목록은 마지막 메뉴를 탭 위까지 스크롤할 수 있는 여백을 확보한다. 계정 상세는 `SettingsDetailLayout`의 복귀·초점 순환을 공유하고 권한 새로고침은 표시하지 않는다. 화면·긴 계정 정보·작은 높이·로그아웃 검사는 `tests/account-management.spec.ts`, 탈퇴는 `tests/account-deletion.spec.ts`와 `apps/web/tests/accountDeletionSession.test.ts`다.

[옷 등록 확인](../../apps/web/src/components/ClassificationConfirmModal.tsx)에서 계절은 여러 개 선택하고, 소재·보온감·브랜드·보관 위치·태그는 아이콘을 눌러 수정한다. 동작 줄이기 설정에서는 아이콘 효과를 생략한다. [사이즈 정보](../../apps/web/src/features/closet/components/RegistrationSize.tsx)는 직접 입력하거나 업로드한 사이즈표의 행을 선택한다. 등록 화면은 특정 표기나 첫 행을 자동으로 선택하지 않는다. 적용한 행과 수치는 현재 옷의 같은 카테고리에서만 다시 선택할 수 있고, 시트를 닫으면 미적용 변경을 버린다.

여러 사진을 함께 고르면 `WardrobeBatchRegistrationDialog`에서 확인 결과를 목록으로 표시한다. `useWardrobeRegistration`은 후보 ID별 초안·선택·공통 계절·부분 실패만 관리하고 분석 사진은 기존 확인 대기열을 참조한다. 저장 클릭 시 대상 ID를 고정해 기존 한 벌 저장 함수를 순서대로 호출하며 성공한 항목만 제거한다. 분석이 진행 중이면 목록이 잠시 비어도 창과 공통 계절을 유지한다. 세부 수정·유사도 비교는 `ClassificationConfirmModal`을 입력 확인 모드로 재사용하며, 이 모드에서는 서버 저장이나 후보 제거를 하지 않는다. 검사는 `tests/wardrobe-batch-registration.spec.ts`, `tests/registration.spec.ts`다.

공유 사진 수집함과 단일·일괄 등록창은 `lockRegistrationScroll`로 스크롤 잠금을 공유한다. 먼저 열린 창이 먼저 닫혀도 마지막 창이 닫힐 때 원래 상태를 복원한다. 네이티브 공유 수신 모듈이 있는 앱에서는 `useSharedWardrobePhotoInbox`가 로그인 후 옷장 진입과 새 공유 이벤트에서 수집함을 확인한다. 옷장 상단에 대기 사진 수와 최대 세 장의 썸네일을 표시하고, `/closet/inbox`에서 전체 선택된 사진을 선택·해제하거나 정리한다. 원본은 사용자가 선택한 사진의 분석을 요청할 때만 읽으며, 기존 자르기 화면에서 확인해야 AI 분류가 시작된다. 목록 조회 API가 없는 이전 공유 지원 앱은 공유 알림 후 사용자가 수집함을 열었을 때만 기존 원본 조회를 사용한다. 기존 편집·분석·등록 확인이 진행 중이면 새 자동 분석을 시작하지 않는다. 공유 파일의 UUID를 기존 계정별 등록 요청 ID로 사용하고, 서버 저장 성공 또는 명시적인 원본 삭제 때에만 기기 대기함의 해당 ID를 정리한다. 자르기·등록 취소나 분석·저장 실패 시 원본은 기기에 남는다. 검사: `tests/wardrobe-share-intake.spec.ts`.

전체 옷 상세는 `ClosetDetailSummary`에서 기본 정보·착용 기록을, `MatchedOutfitsRail`에서 저장된 코디를, `ClosetDetailInformation`에서 펼침형 등록·소재·사이즈·색상·태그 정보를 표시한다. 삭제는 헤더 더보기에서 기존 확인창을 열며 하단 코디 행동을 유지한다. 검사는 `tests/closet-detail-design.spec.ts`다.

옷 등록·정보 수정은 선택적인 `storageLocation`을 저장하고 상세·간단 상세에서 표시한다. 서버 목록 검색과 `wardrobeItemMatchesSearch`에 보관 위치를 함께 포함한다. 태그와 장소는 별개이며 장소 관리 테이블이나 필터 탭은 추가하지 않는다. `WardrobeWearPreferenceSheet`는 재발견 카드와 옷 상세에서 최신 미착용 사유·재개일을 수정한다. 보류 설정 저장은 기존 옷 수정 mutation을 사용하고, 보류 해제도 이 창에서 한다. 검사는 `tests/wardrobe-preferences.spec.ts`다.

## 공통 팝업과 상태

플래너 하루 보기와 코디북에서 `/wear-history`의 온도별 착용 기록을 공유한다. `features/wear-history`가 기온·체감 필터, 같은 조합의 날짜별 기록, 새 날짜에 그대로 또는 옷을 바꿔 담기를 담당한다. 과거 기록은 읽기만 하며 배정은 기존 플래너 mutation을 사용한다. 코디북 코드 로딩에도 같은 입구 공간을 확보한다. 조회·복사 조건과 검사는 [온도별 착용 기록과 다시 담기](planner-weather.md#온도별-착용-기록과-다시-담기)에 있다.

[GlobalUi.tsx](../../apps/web/src/components/GlobalUi.tsx)는 분류 확인·사용권 안내·생성 완료 안내·토스트를 연결한다. 분류 확인은 `useUiStore`의 대기열을 사용한다. 저장 중에는 취소를 막고 완료는 후보 ID로 처리해 다음 사진을 제거하지 않는다.

서버 상태는 TanStack Query, UI 공통 상태는 [useUiStore.ts](../../apps/web/src/stores/useUiStore.ts), 기능별 편집 상태는 각 `features/*/stores`에 있다. 플래너·코디 작성에 필요한 옷장·룩북 데이터는 GlobalUi에서 Query 결과를 Store에 채우는 경로도 있다. 모든 화면이 전체 옷장·룩북을 항상 조회하는 구조는 아니다.

옷 등록의 유사도 비교는 전체 옷장 조회가 성공한 뒤 같은 세부 종류의 옷을 대상으로 실행한다. 기존 세부 종류가 `팬츠`인 하의는 새 옷이 `일반 긴바지`나 `와이드 팬츠`일 때 형태 점수가 기준을 넘으면 후보에 포함한다. 조회 중과 실패는 각각 안내하며 실패 시 다시 확인할 수 있다. [유사도 계산](../../apps/web/src/features/closet/utils/similarWardrobeItems.ts)은 색과 형태 점수를 분리하고, 패턴·다색 옷은 대표색을 비교한다. 화면은 일치한 전체 개수와 유사도가 높은 카드 최대 네 장을 표시한다.

형태 정보가 부족한 기존 옷은 [옷 정보 수정](../../apps/web/src/features/closet/components/ClosetItemEditModal.tsx)에서 저장된 사진을 다시 분석할 수 있다. 분석으로 얻은 형태 정보는 수정 화면에 두고, 저장한 뒤부터 새 옷의 유사도 비교에 사용한다. 색상 분석은 기존 사진으로 새 색상 이름·HEX·색상 구성을 찾아 수정 화면에 채우며, 저장할 때 반영한다. HEX가 비어 있으면 상세에서 ‘미등록’으로 표시하고, 사용자가 값을 비워 저장하면 서버에서도 제거한다.

[usePreviewJobNotification.ts](../../apps/web/src/features/lookbook/hooks/usePreviewJobNotification.ts)는 미확인 생성 결과를 조회한다. 백그라운드에서는 안내를 멈추고, 이번 실행에서 전경에 열어 본 이미지 번호를 계정별로 기억해, 미리보기를 저장·닫은 뒤 완료 목록이 늦게 도착해도 중복 안내하지 않고 확인 처리한다. 현재 실행 중 숨기기와 서버 확인 처리는 별개다. 결과의 저장·복구 구조는 [이미지와 생성 작업](media-jobs.md#생성-작업과-복구)에 있다.

## 전송과 계정 전환

[graphql.ts](../../apps/web/src/lib/graphql.ts)는 브라우저의 API 요청과 `window.ClosetNative.requestGraphql` 전송을 연결한다. API 오류의 `extensions.code`와 세션 만료도 여기서 처리한다. [queryKeys.ts](../../apps/web/src/lib/queryKeys.ts)는 쿼리 키를, [queryClient.ts](../../apps/web/src/lib/queryClient.ts)는 공통 조회·재시도 옵션을 정의한다.

[authQueries.ts](../../apps/web/src/features/auth/api/authQueries.ts)는 로그인·로그아웃 시 Query 캐시 및 옷장·룩북 Store를 초기화한다. 일반 웹은 로그인 응답에서 사용자 정보만 요청하고, API가 발급한 HttpOnly 쿠키로 `me` 조회에 성공하면 localStorage에 `web-session:` 식별자만 남긴다. 이후 요청은 쿠키와 같은 식별자를 `X-Closet-Web-Session` 헤더에 함께 전송한다. 앱은 SecureStore에 토큰을 보관하고 WebView에서는 `native-session:` 식별자를 사용한다. 브리지가 없으면 앱 식별자를 HTTP로 전송하지 않는다.

웹보다 먼저 API에 쿠키 지원을 배포하고, `WEB_ORIGIN`에 웹의 정확한 HTTPS 출처를 지정한다. [main.tsx](../../apps/web/src/main.tsx)는 구버전 웹의 Bearer가 남아 있으면 시작 시 한 번 `me`로 인증하고 쿠키만으로 다시 확인한 뒤 저장된 토큰을 식별자로 교체한다. 실패 시 기존 토큰을 지우고 다시 로그인하도록 한다. 쿠키가 차단되면 일반 웹에서 로그인이 완료되지 않는다.

[auth.ts](../../apps/web/src/lib/auth.ts)는 탭을 열거나 해당 탭에서 로그인·로그아웃했을 때의 식별자를 기억한다. 다른 탭에서 계정을 바꿨다면 이전 탭의 요청을 중단한다. Web Locks를 지원하는 브라우저에서는 이관·로그인·로그아웃·탈퇴를 같은 잠금으로 직렬화해 쿠키 발급과 만료 응답이 뒤바뀌지 않도록 한다.

웹 배포 빌드는 [vite.config.ts](../../apps/web/vite.config.ts)에서 동일 출처의 스크립트만 허용한다. API 주소는 빌드 시 `VITE_API_URL`로 지정하고 이미지 전송은 Cloudflare Images 출처를 사용한다. 외부 프레임 삽입 방지용 `frame-ancestors` 등 HTTP 전용 정책은 웹 호스팅에서 설정해야 한다. 앱 번들은 인라인 모듈을 사용하므로 [native-document.mjs](../../apps/native/scripts/native-document.mjs)에서 하위 프레임·객체·폼 전송을 별도로 제한한다.

추천 기록·생성 요청 복원은 각 기능의 사용자별 키를 사용한다. 설정 저장은 시작 계정·인증 토큰을 실제 캐시·로컬 프로필 반영 직전에도 검사해, 로그아웃·다른 계정·같은 계정 재로그인 뒤의 늦은 응답을 적용하지 않는다.

## 기능 진입점

| 기능 | 주요 위치 |
| --- | --- |
| 옷장·옷 등록 | `apps/web/src/features/closet`, 특히 `hooks/useWardrobeImageAnalysis.ts`, `api/saveWardrobeItem.ts` |
| 룩북·코디·미리보기 | `apps/web/src/features/lookbook`, 특히 `api/lookbookQueries.ts`, `api/previewJobQueries.ts` |
| 플래너·오늘 추천 | `apps/web/src/features/plan`, 특히 `api/plannerQueries.ts`, `api/todayOutfitQueries.ts` |
| 설정·스타일·알림 | `apps/web/src/features/settings`의 pages·API·utils |
| 기기 기능 호출 | `apps/web/src/native-bridge` |

옷을 보관 삭제하면 옷장 Store·상세/페이지 캐시와 선택 상태에서 제거한다. 기존 코디 기록은 보존한다. 옷 상세 조회는 일시 오류의 재시도와 삭제·접근 불가 안내를 구분한다.

플래너 조회·배정·착용·체감·이동 응답은 `wardrobeItem` 관계와 `archivedAt`을 함께 읽어 `PlanEntry.outfitItems`에 둔다. [plannerItems.ts](../../apps/web/src/features/plan/utils/plannerItems.ts)는 날짜 코디의 옷 정보를 우선하고 새로 고른 옷만 활성 옷장 목록에서 찾는다. 삭제 옷을 활성 Store에 병합하지 않으며 날짜 이동 때 관계 정보도 함께 옮긴다. 상세·하루·주간·월간에서는 삭제된 옷의 사진을 유지하고 삭제 상태를 표시한다. 관련 회귀는 `tests/planner-archived-items.spec.ts`다.

코디북도 조회·생성·수정 응답의 옷 관계를 `SavedOutfit.outfitItems`에 둔다. [savedOutfitItems.ts](../../apps/web/src/features/lookbook/utils/savedOutfitItems.ts)는 저장된 관계를 우선해 배치 순서대로 옷을 읽으며, 관계가 없는 기존 데이터는 활성 목록에서 찾는다. 코디 목록·상세·주간 편집 표지·포함된 코디 미리보기에서 이 정보를 사용하고 삭제 상태를 표시한다. 코디 조회는 활성 옷장 Store에 옷을 병합하지 않으며 Store도 `archivedAt`이 있는 옷을 제외한다. 옷 삭제 시 코디북 조회를 무효화해 삭제 상태를 갱신한다. 회귀는 `savedOutfitItems.test.ts`와 `tests/lookbook-archived-items.spec.ts`다.

삭제 옷이 포함된 상세는 기존 AI 사진 보기·착용·체감·코디 삭제를 유지하며, 삭제 옷을 교체하기 전에는 새 AI 생성·변경 저장·플래너에서 코디북 복사를 제한한다. 교체창 취소는 기존 구성과 사진을 유지한다.

플래너와 코디북 상세가 공유하는 `OutfitWardrobePicker`는 슬롯에 맞는 활성 옷을 세부 카테고리·검색어·계절·색상으로 거른다. 룩북 만들기와 공유하는 필터 패널에서 최근 착용 옷도 숨길 수 있다. 숨기기는 기본으로 꺼져 있으며, 기존 계정의 저장 기간(기본 7일)을 초기값으로 사용하며, 3·7·14·30일을 옷 선택 화면에서만 변경할 수 있다. 한국의 오늘부터 설정 일수 전까지 착용을 확인한 옷을 숨기며, 필터는 보이는 목록에만 적용하고 이미 고른 옷은 유지한다.

하루 날짜의 `PlannerOutfitPicker`는 `PlannerOutfitGallery`에서 후보를 갤러리·목록으로 탐색하고 고정 하단 버튼에서 배정한다. `PlannerOutfitThumbnailRail`은 썸네일 좌우 탐색과 활성 코디의 가로 위치만 관리하며 계절·스타일은 각각 공통 `OptionPickerField`의 선택창에서 고르며 포털 팝업이 열렸을 때 배경을 비활성화한다. 선택값과 초점 복귀를 유지한다. 탐색 자체는 저장하지 않으며 예정·착용 기록 등록을 유지한다. 주간 편집은 `PlannerWeeklyDateStrip`을 스크롤 영역과 분리하고 후보를 `PlannerWeeklyOutfitGrid`에 배치한다. `useWeeklyOutfitDraft`는 날짜별 초안과 되돌리기, 기존 날짜별 저장 요청의 순서를 관리한다. `PlannerOutfitCompositionSheet`와 기존 코디 상세는 `OutfitCompositionItems`를 공유한다.

플래너에서 공통 코디 작성 화면으로 들어온 경우와 날짜 상세의 직접 편집에서는 `OutfitCompactWardrobe`를 사용한다. 빠른 사진 레일은 추가 가능한 활성 아이템을 보여주고 슬롯 교체·이너 구성은 기존 보드에서 시작한다. 확장 목록은 모바일 3열과 `OutfitMiniLook` 미리보기를 사용하며, 작성 상태와 날짜 저장은 기존 부모 화면이 관리한다. 비플래너 코디 작성 및 상세의 기본 선택 UI는 유지한다.

## 날짜별 코디와 사진

주간 배정은 `SetPlannerEntry`가 반환한 날짜별 복사본을 캐시·Store에 반영한다. 원본 코디북 ID로 덮어쓰지 않으며 선택 표시는 옷 ID 집합으로 비교한다. 날짜 상세의 저장과 코디북 복사는 별도 행동이다. 저장된 날짜 사진과 코디북 사진은 공용 완료 캐시보다 우선하고, 현재 화면에서 사용자가 명시적으로 생성·선택한 결과만 새 사진 초안으로 쓴다. 날짜 이동은 이미지 자산 번호도 함께 옮긴다. 회귀는 `tests/planner-snapshots.spec.ts`와 `tests/planner-preview-progress.spec.ts`다.

## 잊고 있던 옷

옷장 기본 목록에서 `WardrobeRediscoveryButton`을 목록 위 검색 버튼 옆에 둔다. 버튼이나 재발견 푸시에서 `/closet/rediscovery`의 `WardrobeRediscoveryPage` 전체 화면 목록을 연다. 검색·필터·다중 선택·옷 상세에서는 입구 버튼을 숨긴다. `useWardrobeRediscovery`는 화면을 연 동안 계정 ID와 한국 날짜로 조회를 구분하고 재진입·날짜 전환·앱 복귀 시 현재 후보를 확인한다. 후보는 서버의 전체 활성 옷장에서 선정한다.

`WardrobeRediscoveryCarousel`은 한 벌의 큰 사진과 다음 카드 일부를 보여주며 직접 스와이프·버튼·방향키로만 이동한다. 한 벌이면 넘김 조작을 숨긴다. 마지막 착용 기록의 경과일과 `lastWornTemperatureC`(그날 하루 평균)를 표시하고, 기록이 없으면 경과일·기온을 만들지 않는다. 옷 상세의 `from` 경로에 현재 카드 ID를 담아 돌아오면 해당 카드로 복원한다. 로딩·오류 재시도·후보 소멸의 빈 상태를 제공한다.

`useRediscoveryImpression`은 현재 카드가 절반 이상 보이고 앱이 전면일 때만 해당 ID를 확인한다. 가로 영역 밖의 카드와 추천 시트 뒤에서는 기록하지 않는다. 확인 실패는 다음 노출·복귀·재진입 이벤트에서 다시 시도하며 체류시간 조건은 없다. 후보가 세 벌 이하이면 다음 날에도 같은 옷이 나올 수 있다. 선정 결과는 당일 유지하며 노출 확인으로 재조회하거나 옷 수정 시각을 바꾸지 않는다. `이 옷으로 코디 만들기`는 기존 `TodayOutfitRecommendationPopover`의 `baseItem` 진입점을 사용하므로 등록된 계절로 바로 추천하며 사용권 확인과 추천 기록은 같은 경로를 사용한다. `당분간 안 보기`는 기존 사유·재개일 설정 창을 연다.

설정 → 푸시 알림(`/settings/notifications`)의 `RediscoveryPushSetting`은 ‘잊고 있던 옷 알림’으로 계정별 `rediscoveryPushEnabled`를 표시하고 `setWardrobeRediscoveryPushEnabled`로 저장한다. 기본 OFF이며 기기 알림 권한이 없으면 저장된 수신 선택을 유지한 채 비활성화한다. 권한을 허용하면 기존 선택을 변경할 수 있다. 프로필 저장과 같은 세션 보호 경로를 사용하며 웹에서는 앱 전용으로 비활성화한다. 재발견 목록의 `RediscoveryNotificationLink`에서도 같은 화면으로 이동하고, `from=rediscovery`와 현재 `item`을 전달해 닫기·Escape 시 보던 옷으로 복원한다. 목록 조회가 늦어도 해당 옷의 알림 설정 링크가 준비되면 초점을 돌려준다. 사용자가 이미 다른 조작으로 초점을 옮겼다면 유지한다.

푸시 알림은 수신 종류·기기 알림 권한·테스트 전송을, 날씨 및 위치(`/settings/weather-location`)는 날씨 사용·위치 권한·위치 사용 안내를 관리한다. 기존 `/settings/notifications-weather`는 알림 화면으로 교체 이동한다. 두 화면은 `SettingsDetailLayout`과 `useSettingsDetailFocus`의 헤더·복귀 경로·Tab 순환·Escape 닫기를 공유하고, `useSettingsPermission`은 해당 종류의 권한만 읽는다. `useWeatherLocationSettings`만 기존 날씨 저장 키와 변경 이벤트를 갱신한다. 기기 권한은 요청 또는 설정 이동 행으로, 수신 동의·웹 날씨 사용은 스위치로 표시한다. 최근 착용 확인 팝업과 별도 설정은 제거했으며 기존 주소는 설정 메뉴로 교체 이동한다. 화면 흐름 검사는 `tests/notification-weather.spec.ts`다.

알림 화면은 수신에 먼저 필요한 기기 권한을 위에 표시한다. 기기 권한이 없으면 ‘받을 알림’ 전체를 `disabled` fieldset으로 흐리게 표시하고 허용 필요 안내를 한 줄로 제공한다. 저장된 ON/OFF 선택은 바꾸지 않으며 권한 허용 후에만 두 스위치를 조작할 수 있다. 발송 조건은 항목 설명에 표시하고 테스트 전송은 별도 영역에서 바로 선택한다.

‘작업 완료 알림’은 계정별 `completionPushEnabled`를 `setCompletionPushEnabled`로 저장한다. 기본 ON을 유지하며 끄면 서버의 AI 완료·실패 기기 알림을 생략한다. `PushPreferenceSetting`이 두 알림의 권한별 비활성화·저장 결과 표시를 공유하고, mutation이 본인 세션을 보호한다. 계정 설정 조회 실패의 재시도는 화면에서 한 번만 표시하며 두 수신 선택은 독립적이다. 앱 안에서 보는 결과와 완료 팝업은 이 설정으로 끄지 않는다.

웹 진입점은 `features/closet/api/wardrobeRediscoveryQueries.ts`, 화면 검사는 `tests/wardrobe-rediscovery.spec.ts`다.

## 관련 검사

웹 타입은 `pnpm --filter @closet/web exec tsc -b`, lint는 `pnpm --filter @closet/web lint`다. 웹에는 전용 `typecheck` 스크립트가 없다.

단위 테스트는 `apps/web/tests/*.test.ts`, 사용자 흐름 검사는 `tests/*.spec.ts`에 있다. 예를 들어 `previewJobRecovery.test.ts`는 작업 복원, `todayOutfitQueries.test.ts`는 추천 기록, `outfitWearSummary.test.ts`는 착용 요약을 검사한다. 단위 테스트 실행과 E2E의 통신 대체 범위는 [개발과 검증](development.md#단위-테스트와-통합-테스트)에 있다.
