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
 * 크롬 웹 스토어의 eatbid 확장 주소. 목록에 뜨지 않는 비공개 게시라 이 주소를 아는 사람만 설치한다(ADR 0079).
 * 랜딩 시작 단계와 설치 안내 화면이 같은 주소를 가리키도록 여기 하나만 둔다(#771).
 */
export const EXTENSION_STORE_URL =
  'https://chromewebstore.google.com/detail/eatbid/cioiadncpcloimkghdbabhjpdmlcignh';
