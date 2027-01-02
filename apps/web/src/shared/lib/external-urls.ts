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
 * 크롬 웹 스토어의 eatbid 확장 주소. 스토어 목록·검색에는 뜨지 않는 비공개 링크지만(ADR 0079) 공개 랜딩과 내 계정에 싣는다 —
 * 값은 이용권이 막으므로 설치를 누구에게나 열어 둔다(ADR 0089, PDR 0017 결정 3). 랜딩 시작 단계와 설치 안내 화면이 같은 주소를
 * 가리키도록 여기 하나만 둔다(#771·#659, 공개 도움말 #706). 스토어 id는 manifest `key`로 고정돼 있어 환경마다 다르지 않다(ADR 0079 결정 3).
 * 스토어 항목을 내리면 `null`로 바꾼다 — 랜딩·내 계정·도움말 모두 갈 곳 없는 단추를 그리지 않는다.
 */
export const EXTENSION_STORE_URL: string | null =
  'https://chromewebstore.google.com/detail/eatbid/cioiadncpcloimkghdbabhjpdmlcignh';

/** 구글이 크롬을 내려받게 하는 공식 주소. 크롬이 아닌 PC 브라우저로 내 계정을 연 사람에게 준다(#659). */
export const CHROME_DOWNLOAD_URL = 'https://www.google.com/chrome/';

/** 공정거래위원회 사업자정보 공개 페이지. 뒤에 하이픈 없는 사업자등록번호를 붙인다(전자상거래법 제10조, #709). */
export const FTC_BUSINESS_INFO_BASE = 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=';

/** 비즈노의 업체 한 곳 화면. 뒤에 하이픈 없는 사업자등록번호 열 자리를 붙인다. 운영자가 업체 전화번호를 찾을 때 새 창으로 연다(#1685). */
export const BIZNO_FIRM_BASE = 'https://bizno.net/article/';

/** 지도 검색 주소. 뒤에 인코딩한 검색어(`경남 김해시 상호`)를 붙인다. 운영자가 업체 전화번호를 찾을 때 새 창으로 연다(#712·#1689). */
export const NAVER_MAP_SEARCH_BASE = 'https://map.naver.com/p/search/';
export const KAKAO_MAP_SEARCH_BASE = 'https://map.kakao.com/link/search/';

/**
 * eaT 공개 첫 화면. 공고별 주소가 없어(eaT는 주소 인자를 읽지 않음) 첫 화면만 가리킨다. 수집이 늦을 때 머리의 `eaT에서 확인`이
 * 새 창으로 연다(ADR 0121, #918).
 */
export const EAT_SITE_URL = 'https://ns.eat.co.kr/NeaT/eats/index.html';
