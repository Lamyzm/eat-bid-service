/**
 * @module 책임: Web이 가리키는 바깥 주소(운영 도메인·Problem type 이름)를 한 곳에서 소유한다. 다른 파일에
 * `http(s)://` 주소를 적는 것은 `external-url-literal` 검사가 막는다(#570).
 */

/** 운영 도메인. 빌드 환경에 공개 주소가 없을 때의 기본값이다 — 검색엔진에 localhost가 실리는 것보다 해가 없다. */
export const PRODUCTION_SITE_ORIGIN = 'https://eatbid.net';

/** Problem Details `type`의 이름 공간. 찾아가는 주소가 아니라 오류 종류의 식별자다. */
export const PROBLEM_TYPE_BASE = 'https://eatbid.dev/problems/';

/** 저장소 main 가지의 파일 보기 주소. 운영자 화면이 경보의 대응 문서(저장소 안 경로)를 여는 데 쓴다(#576). */
export const REPOSITORY_BLOB_BASE = 'https://github.com/Lamyzm/eat-bid-service/blob/main/';

/**
 * 크롬 웹 스토어의 eatbid 확장 게시본. 목록에 뜨지 않는 공개 링크(ADR 0079 결정 1)라 스토어 검색으로는 찾을 수 없어, 고객이 닿는 길은
 * 이 주소를 건 링크뿐이다.
 */
export const EXTENSION_STORE_LISTING_URL =
  'https://chromewebstore.google.com/detail/eatbid/cioiadncpcloimkghdbabhjpdmlcignh';

/** eaT(공공급식통합플랫폼) 첫 화면. 확장이 붙는 주소(`ns.eat.co.kr`)와 같은 곳이라 여기서 로그인하면 패널이 공고를 읽는다. */
export const EAT_SITE_URL = 'https://ns.eat.co.kr/';
