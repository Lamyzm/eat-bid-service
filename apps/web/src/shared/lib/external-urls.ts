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

/** 공정거래위원회 사업자정보 공개 페이지. 뒤에 하이픈 없는 사업자등록번호를 붙인다(전자상거래법 제10조, #709). */
export const FTC_BUSINESS_INFO_BASE = 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=';
