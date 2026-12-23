/**
 * @module 책임: 대시보드 첫 주소를 정하는 유일한 자리다. 로그인 뒤 기본 주소, 업무 화면 로고, 랜딩의 `내 홈으로`, `/dashboard` 이동, 설치한 앱의
 * 첫 주소가 모두 이 값을 읽는다(#1269). 첫 화면을 바꾸는 변경(#1185)은 이 값만 바꾼다.
 *
 * `next.config.ts`도 읽으므로 별칭(`@/…`) import를 두지 않는다.
 */
export const DASHBOARD_HOME_PATH = '/results';
