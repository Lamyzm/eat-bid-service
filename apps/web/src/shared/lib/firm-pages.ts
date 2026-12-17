/**
 * @module 책임: 업체 화면(업체 찾기·업체 상세)과 그리로 가는 링크·머리 찾기 업체 묶음을 여는 runtime 플래그 하나를 읽는다(#1005).
 *
 * 업체 이름 검색과 상세는 문 둘(eaT 약관 재배포 제한 확인, 정정 요청으로 이름 내리는 처리가 모든 노출에 들어감)이 끝나기 전에는 열지 않는다
 * (ADR 0099 결정 7, 06 §6.3). 화면은 먼저 지어 두고 이 값 하나로 연다 — build를 다시 하지 않고 배포 설정만 바꿔 열고 닫는다. 그래서
 * `NEXT_PUBLIC_`이 아닌 서버 환경 값이고, 요청 시점(Suspense 안 dynamic 경계)에서만 읽는다. 값이 없거나 `on`이 아니면 닫힘이다.
 */
export function firmPagesOpen(): boolean {
  return process.env.EATBID_FIRM_PAGES === 'on';
}
