// 공유 사진 분석 결과가 수집함의 경로 전환보다 먼저 열릴 수 있어 닫히는 순서에 의존하지 않는다.
let openDialogs = 0
let initialOverflow = ''

/** 수집함과 등록창 중 마지막 창이 닫힐 때 첫 창을 열기 전의 스크롤 상태를 복원한다. */
export function lockRegistrationScroll() {
  if (openDialogs === 0) {
    initialOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  openDialogs++
  return () => {
    openDialogs--
    if (openDialogs === 0) document.body.style.overflow = initialOverflow
  }
}
