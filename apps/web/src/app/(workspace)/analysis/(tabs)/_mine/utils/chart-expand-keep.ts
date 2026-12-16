/**
 * @module 책임: 심화 분석 '내 지역' 크게 보기 판이 닫을 때 다시 쓸 검색 값 목록(보기 `chart`·기간 `period`)을 소유한다. 서버 화면(그림이
 * 사라진 갈래)과 판이 함께 쓰므로 client 전용 parser 모듈과 떼어 둔다.
 */

/**
 * 크게 보기 판 안에서 바꿀 수 있는 검색 값이다. 판을 닫으면 쌓은 주소 칸을 지운 뒤 이 값을 다시 쓴다. 기간은 서버가 다시 세는 값이라
 * 화면을 다시 읽는다.
 */
export const AREA_CHART_EXPAND_KEEP = { keys: ['chart', 'period'], shallow: false } as const;
