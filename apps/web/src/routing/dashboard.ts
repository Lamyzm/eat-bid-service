/**
 * @module 책임: 대시보드 첫 주소를 정하는 유일한 자리다. 로그인 뒤 기본 주소, 업무 화면 로고, 랜딩의 `내 홈으로`, `/dashboard` 이동, 설치한 앱의
 * 첫 주소가 모두 이 값을 읽는다(#1269). 위 메뉴의 `홈`과 운영 틀의 `사장님 화면`도 같다(#1403). 첫 화면을
 * 바꾸는 변경은 이 값만 바꾼다.
 */
export const DASHBOARD_HOME_PATH = '/home';

/** 홈의 전국 현황판 칸을 펼친 주소다. 칸 이름은 `home/_national-board/utils/tile.ts`의 id다. */
export const NATIONAL_BOARD_PATH = '/home?open=national';
