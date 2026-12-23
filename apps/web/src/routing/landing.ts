/**
 * @module 책임: 랜딩의 공개 주소와, 세션 쿠키가 있는 사람에게 같은 주소에서 대신 보이는 정적 화면의 안쪽 주소를 가진다(#1269).
 * `next.config`도 읽으므로 별칭(`@/…`) import를 두지 않는다.
 */

/** 로그인 여부와 상관없이 누구에게나 랜딩을 보이는 주소다. */
export const LANDING_PATH = '/';

/**
 * `/`와 같은 랜딩인데 시작 단추가 `내 홈으로`이고 끝 구역에 신청 안내가 없는 화면이다. 주소창에는 나오지 않는다 — `next.config`가 `/` 요청을 이 화면으로 넘기고, 직접 열면
 * 게이트가 `/`로 보낸다.
 */
export const SIGNED_IN_LANDING_PATH = '/landing-signed-in';
