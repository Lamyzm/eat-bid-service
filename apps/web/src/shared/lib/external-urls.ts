/**
 * @module 책임: Web이 가리키는 바깥 주소(운영 도메인·개발용 API·Problem type 이름)를 한 곳에서 소유한다. 다른 파일에
 * `http(s)://` 주소를 적는 것은 `external-url-literal` 검사가 막는다(#570).
 */

/** 운영 도메인. 빌드 환경에 공개 주소가 없을 때의 기본값이다 — 검색엔진에 localhost가 실리는 것보다 해가 없다. */
export const PRODUCTION_SITE_ORIGIN = 'https://eatbid.net';

/** 로컬 개발에서만 허용하는 Nest 기본 origin. 운영은 명시적 `API_URL`을 강제한다. */
export const DEVELOPMENT_API_ORIGIN = 'http://localhost:4400';

/** Problem Details `type`의 이름 공간. 찾아가는 주소가 아니라 오류 종류의 식별자다. */
export const PROBLEM_TYPE_BASE = 'https://eatbid.dev/problems/';
