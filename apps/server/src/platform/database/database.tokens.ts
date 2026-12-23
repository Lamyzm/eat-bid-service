/** @module 책임: 목적이 제한된 데이터베이스 port 주입 토큰을 소유한다. */
export const DATABASE_CONNECTION = Symbol("DATABASE_CONNECTION");
/**
 * 기능 모듈이 자기 adapter를 만들 때 받는 query builder다. `*.module.ts`만 import한다 — controller나 use case가 받으면 port를 거치지 않고
 * SQL을 쓰는 길이 생긴다(ADR 0131 결정 2, `check-server-boundaries.mjs`가 막는다).
 */
export const DATABASE = Symbol("DATABASE");
export const DATABASE_READINESS = Symbol("DATABASE_READINESS");
export const UNIT_OF_WORK = Symbol("UNIT_OF_WORK");
/**
 * 한 응답 안의 여러 조회가 같은 스냅샷을 읽어야 할 때 쓰는 읽기 전용 경계다. 쓰기 `UNIT_OF_WORK`와
 * 나눈 이유는 격리 수준과 접근 방식이 다르기 때문이다. 하나로 합치면 읽기 경로가 쓰기 트랜잭션을 얻는다.
 */
export const READ_SNAPSHOT = Symbol("READ_SNAPSHOT");
export const REGISTERED_BUSINESS_READER = Symbol("REGISTERED_BUSINESS_READER");
export const OWN_BID_READER = Symbol("OWN_BID_READER");
export const MARKET_ROUND_READER = Symbol("MARKET_ROUND_READER");
export const SEGMENT_MARKET_READER = Symbol("SEGMENT_MARKET_READER");
export const MORNING_HABIT_READER = Symbol("MORNING_HABIT_READER");
export const BID_DISPLAY_LEDGER = Symbol("BID_DISPLAY_LEDGER");
export const BID_REVIEW_READER = Symbol("BID_REVIEW_READER");
export const AUCTION_LEDGER_READER = Symbol("AUCTION_LEDGER_READER");
export const AREA_ANALYSIS_READER = Symbol("AREA_ANALYSIS_READER");
export const AUCTION_READER = Symbol("AUCTION_READER");
export const AUCTION_ROSTER_READER = Symbol("AUCTION_ROSTER_READER");
export const OPEN_AUCTION_READER = Symbol("OPEN_AUCTION_READER");
export const OPEN_AUCTION_SUMMARY_READER = Symbol("OPEN_AUCTION_SUMMARY_READER");
export const ELIGIBILITY_AREA_READER = Symbol("ELIGIBILITY_AREA_READER");
export const ANALYSIS_TIME_SERIES_READER = Symbol("ANALYSIS_TIME_SERIES_READER");
export const ANALYSIS_CONDITION_OPTIONS_READER = Symbol("ANALYSIS_CONDITION_OPTIONS_READER");
export const ANALYSIS_HISTORY_READER = Symbol("ANALYSIS_HISTORY_READER");
export const ANALYSIS_DISTRIBUTION_READER = Symbol("ANALYSIS_DISTRIBUTION_READER");
export const FLOOR_LINE_READER = Symbol("FLOOR_LINE_READER");
/** 운영자가 계정 이용권을 발급·연장·취소·해지하는 port다(ADR 0089 결정 2). */
export const ACCOUNT_PASS_STORE = Symbol("ACCOUNT_PASS_STORE");
/** 값을 줄지 정하는 판정이 계정 이용권을 읽는 port다(ADR 0089 결정 1). 운영자 쓰기 port와 토큰을 나눈다. */
export const ACCOUNT_PASS_READER = Symbol("ACCOUNT_PASS_READER");
export const MARKET_SEAT_ADMIN_STORE = Symbol("MARKET_SEAT_ADMIN_STORE");
/** 금액을 내기 전에 공고 배정을 읽고 쓰는 port다(ADR 0071 결정 3). 운영자 자리 관리 쓰기와 토큰을 나눈다. */
export const SEAT_ASSIGNMENT_STORE = Symbol("SEAT_ASSIGNMENT_STORE");
/** 운영자가 업체를 찾고 둘러보는 읽기다(#251). 최근 본 업체 쓰기와 토큰을 나눠 읽기 경로가 쓰기 표면을 얻지 않게 한다. */
export const OPERATOR_FIRM_READER = Symbol("OPERATOR_FIRM_READER");
export const OPERATOR_CUSTOMER_READER = Symbol("OPERATOR_CUSTOMER_READER");
export const OPERATOR_CUSTOMER_CHANGE_STORE = Symbol("OPERATOR_CUSTOMER_CHANGE_STORE");
/** 운영자가 고객·업체에 남기는 연락 기록과 다시 연락할 날이다(#695). */
export const OPERATOR_NOTE_STORE = Symbol("OPERATOR_NOTE_STORE");
/** 업체의 `영업 안 함`과 운영자가 적은 업체 전화번호다(#712). */
export const OPERATOR_FIRM_SALES_STORE = Symbol("OPERATOR_FIRM_SALES_STORE");
/** 운영 할 일의 계정·운영 기록 쪽 읽기다(#701). 종류마다 사실을 소유한 모듈의 port를 따로 둔다. */
export const OPERATOR_TASK_READER = Symbol("OPERATOR_TASK_READER");
/** 운영 할 일의 이용권 쪽 읽기다(만료 두 종류와 세는 고객, #701). 이용권 쓰기 port와 토큰을 나눈다. */
export const PASS_TASK_READER = Symbol("PASS_TASK_READER");
/** 사업장 공고 집합으로 같은 공고에 함께 넣은 고객을 세는 읽기다(#707). 할 일·고객 화면·자리 화면이 같은 규칙을 쓴다. */
export const SHARED_CUSTOMER_READER = Symbol("SHARED_CUSTOMER_READER");
export const OPERATOR_RECENT_FIRM_STORE = Symbol("OPERATOR_RECENT_FIRM_STORE");
/** 등록 사업장마다 넣을 공고를 고를 참가제한지역 읽기다(#419). */
export const BUSINESS_AREA_READER = Symbol("BUSINESS_AREA_READER");
/** 넣을 공고 조건 판의 칸마다 공고 수 읽기다(#919). */
export const BID_BOARD_FACET_READER = Symbol("BID_BOARD_FACET_READER");
/** 넣을 공고의 두 build anti-join 바뀐 줄 읽기다(#919). */
export const BID_BOARD_ARRIVAL_READER = Symbol("BID_BOARD_ARRIVAL_READER");
/** 넣을 공고 `이 품목 첫 공고` 판정 재료 읽기다(#505, #919). */
export const BID_BOARD_ITEM_HISTORY_READER = Symbol("BID_BOARD_ITEM_HISTORY_READER");
/** 결과 화면 `내 공고`의 계정 단위 장부·달 칩·바뀐 줄 읽기다(#924). */
export const MY_AUCTION_LEDGER_READER = Symbol("MY_AUCTION_LEDGER_READER");
/** 결과 화면 `내 지역 다른 공고`의 회차 사실·지역 읽기다(#924). */
export const AREA_AWARDS_READER = Symbol("AREA_AWARDS_READER");
/** 공고 상세 `이 지역 낙찰 점`의 활성 지역 mart build 읽기다(#931). */
export const AWARD_POINTS_READER = Symbol("AWARD_POINTS_READER");
/** 전국 낙찰 옅은 점의 활성 지역 mart build 읽기다(#1044). */
export const NATIONAL_AWARD_POINTS_READER = Symbol("NATIONAL_AWARD_POINTS_READER");
export const AREA_MARKET_READER = Symbol("AREA_MARKET_READER");
/** 학교 상세의 머리·요약·자주 넣는 업체 읽기다(#933). */
export const ORGANIZATION_DETAIL_READER = Symbol("ORGANIZATION_DETAIL_READER");
/** 머리 찾기의 기관 목록·공고번호 읽기다(#938). */
export const HEAD_SEARCH_READER = Symbol("HEAD_SEARCH_READER");
/** 업체 상세·업체 찾기의 업체 회차 mart 읽기다(#936). */
export const FIRM_DETAIL_READER = Symbol("FIRM_DETAIL_READER");
/** 업체 검색 하루 횟수의 원자적 증가다(#936). 읽기 port와 토큰을 나눠 읽기 경로가 쓰기 표면을 얻지 않게 한다. */
export const FIRM_SEARCH_USAGE_STORE = Symbol("FIRM_SEARCH_USAGE_STORE");
export const BUSINESS_EAT_OBSERVATION_STORE = Symbol("BUSINESS_EAT_OBSERVATION_STORE");
/** 활성 학습 맞춤 값 build의 (업체, 공고 목록) 읽기다(ADR 0076 결정 6). 지정 쓰기와 토큰을 나눠 읽기 경로가 쓰기 표면을 얻지 않게 한다. */
export const LEARNED_PICK_READER = Symbol("LEARNED_PICK_READER");
/** 학습 지정과 연결 계정 결정 쓰기다(ADR 0089 결정 3·4). 호출자의 transaction 안에서만 쓴다. */
export const LEARNED_PICK_DESIGNATION_STORE = Symbol("LEARNED_PICK_DESIGNATION_STORE");
export const NUMBER_LINK_STORE = Symbol("NUMBER_LINK_STORE");
export const MY_FLOOR_BID_READER = Symbol("MY_FLOOR_BID_READER");
export const CODE_READER = Symbol("CODE_READER");
export const ACCOUNT_REPOSITORY = Symbol("ACCOUNT_REPOSITORY");
/** 운영자 권한 판정만 읽는다. 계정 저장소에 붙이면 guard가 계정 쓰기 표면까지 얻는다. */
export const OPERATOR_GRANT_READER = Symbol("OPERATOR_GRANT_READER");
export const REGION_PREFERENCE_REPOSITORY = Symbol("REGION_PREFERENCE_REPOSITORY");
/**
 * 결과 '확인함' 커서의 읽기와 쓰기를 다른 토큰으로 준다(ADR 0129 결정 2). 홈 집계는 읽기 토큰만 받아 홈을 그리는 중에 커서를
 * 옮기는 표면을 얻지 못한다. 쓰기는 사용자가 결과를 본 뒤 보내는 command 하나뿐이다.
 */
export const RESULT_SEEN_CURSOR_READER = Symbol("RESULT_SEEN_CURSOR_READER");
export const RESULT_SEEN_CURSOR_STORE = Symbol("RESULT_SEEN_CURSOR_STORE");
export const CONTACT_REPOSITORY = Symbol("CONTACT_REPOSITORY");
/** 고객 준비 상태(사업장별 첫 eaT 관측·이용권 줄)를 한 스냅샷으로 읽는 port다(ADR 0096 결정 1). 쓰기 표면이 없다. */
export const READINESS_READER = Symbol("READINESS_READER");
export const FILTER_COMBINATION_REPOSITORY = Symbol("FILTER_COMBINATION_REPOSITORY");
/**
 * 조합이 몇 건인지는 열린 공고를 세는 일이라 저장 port와 다른 토큰이다. 하나로 합치면 account의
 * 저장 adapter가 mart를 읽게 되고 모듈 경계가 토큰에서 무너진다.
 */
export const OPEN_AUCTION_FILTER_COUNTS_READER = Symbol("OPEN_AUCTION_FILTER_COUNTS_READER");

/** 운영자 확인 대상의 다시 계산한 성적은 mart 읽기 하나다. 연결 자체는 이 전역 모듈 밖으로 내보내지 않으므로 reader를 토큰으로 건넨다(#444). */
export const VALUE_CHECK_SCORE_READER = Symbol("VALUE_CHECK_SCORE_READER");

/** 장부의 다시 계산한 값(PDR-0034)은 재생 성적 build의 달 성적과 공고 줄 읽기다. 성적 reader를 거쳐 같은 build를 읽는다(ADR 0128). */
export const REPLAY_VALUE_READER = Symbol("REPLAY_VALUE_READER");

/** 공고 상세 eatbid 줄의 회차 사실(하한율·기초금액·개찰 시각)은 스냅샷 handle로 활성 회차 요약을 읽는다(#1175). */
export const REPLAY_AUCTION_FACT_READER = Symbol("REPLAY_AUCTION_FACT_READER");

/** 운영자 수집 관제는 수집·감시 원장 읽기뿐이다. 연결을 이 전역 모듈 밖으로 내보내지 않으므로 reader를 토큰으로 건넨다(ADR 0092, #574). */
export const COLLECTION_MONITOR_READER = Symbol("COLLECTION_MONITOR_READER");

/** 수집 표지는 운영자 관제와 같은 원장을 읽지만 공개 범위가 달라 port를 나눈다(ADR 0121 결정 4). */
export const INTAKE_STATUS_READER = Symbol("INTAKE_STATUS_READER");
/** 오늘 수집의 회차 띠·시도별 건수·회차 묶음 줄 읽기다(#927). */
export const INTAKE_TODAY_READER = Symbol("INTAKE_TODAY_READER");
