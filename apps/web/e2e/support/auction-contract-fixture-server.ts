import { auctionV1Operations, auctionV1ResponseSchema } from '@eatbid/contracts/api/v1/auctions';

import {
  ACTIVATE_BUILD_PATH,
  COUNTS_PATH,
  LINEAGE_PATH,
  NATIONAL_ARRIVAL_PATH,
  RESET_PATH,
  activateNextBuild,
  countRequest,
  observedCounts,
  observedLineage,
  resetObservations
} from './cache-observability';
import { myAccountResponse, resetAccounts } from './my-account-fixture';
import { analysisDistributionResponse } from './analysis-distribution-fixture';
import { analysisTimeSeriesResponse } from './analysis-time-series-fixture';
import {
  areaDetailFixtureResponse,
  areaDetailPointsResponse
} from './analysis-area-detail-fixture';
import { analysisAreasFixtureResponse } from './analysis-areas-fixture';
import { auctionBoardResponse } from './auction-board/responses';
import { valueSourceResponse } from './auction-board/value-source';
import { auctionItemCellsResponse } from './auction-item-cells-fixture';
import { auctionLedgerResponse } from './auction-ledger-fixture';
import { auctionRosterResponse } from './auction-roster-fixture';
import { floorLinesResponse } from './floor-lines-fixture';
import { firmResponse } from './firm-fixture';
import { headSearchResponse } from './head-search-fixture';
import { myBidBoardResponse } from './my-bid-board-fixture';
import { workBoardFixtureResponse } from './work-board-fixture';
import { openingsResponse } from './openings-fixture';
import { openingAuctionResponse } from './openings/detail';
import { operatorAdminFailureResponse } from './operator-admin-failure-fixture';
import { operatorCustomerResponse } from './operator-customer-fixture';
import { operatorFirmLedgerResponse } from './operator-firm-ledger-fixture';
import { resetValueChecks, valueCheckResponse } from './value-check-fixture';
import { operatorFirmsResponse } from './operator-firms-fixture';
import { operatorFirmListResponse } from './operator-firm-list-fixture';
import { recordLinkResponse, resetRecordLinks } from './operator-call/record-link';
import { operatorCallResponse } from './operator-call/responses';
import { resetCallScript } from './operator-call/script';
import { resetOperatorCalls } from './operator-call/state';
import { operatorSeatsResponse } from './operator-seats-fixture';
import { operatorTrialAccountResponse } from './operator-trial-account-fixture';
import { organizationLedgerResponse } from './organization-ledger-fixture';
import { myBusinessesResponse } from './my-businesses-fixture';
import { myHomeResponse, resetHomeSeen } from './my-home-fixture';
import {
  nationalArrivalResponse,
  nationalHomeResponse,
  resetNationalArrivals
} from './home-national-fixture';
import { myWorkResponse } from './my-work-fixture';
import { noteOpenedAuction } from './split-values';
import { myResultsFixtureResponse } from './my-results-fixture';
import { nationalAwardPointsResponse } from './national-award-points-fixture';
import { openAuctionsResponse } from './open-auctions-fixture';
import { openAuctionSummaryResponse } from './open-auctions-summary-fixture';
import { resultBoardResponse } from './result-board-fixture';
import { sessionResponse } from './session-fixture';

// 호가창이 코호트를 만들 재료다. 하한율 90·낙찰방식 003·경남 창원은 남산초 실관측 회차의 값이며
// 이 셋이 없으면 비교집단 탭이 조회 자체를 만들지 못한다.
const COHORT_TERMS = {
  floorRate: { value: '90.000', unit: 'percentage-points' },
  awardMethod: { codeValueId: '31', code: '003', scheme: 'eat:award-method', label: '적격심사' }
} as const;
const COHORT_LOCATION = {
  sido: { codeValueId: '41', code: '48', scheme: 'eat:auction-location-sido', label: '경상남도' },
  sigungu: {
    codeValueId: '43',
    code: '48120',
    scheme: 'eat:auction-location-sigungu',
    label: '창원시'
  }
} as const;
const COHORT_CLASSIFICATION = { itemLabel: '축산' } as const;

const HOSTNAME = '127.0.0.1';
// 캐시 e2e는 프로덕션 빌드로 도는 별도 web 인스턴스를 쓰므로 fixture도 자기 포트에서 따로 뜬다.
// 두 스위트가 같은 fixture 프로세스를 공유하면 요청 카운터가 서로 섞인다.
const PORT = Number(process.env.EATBID_FIXTURE_PORT ?? 4410);
const SUCCESS_AUCTION_ID = '9007199254740993';
const FAILURE_AUCTION_ID = '9007199254740994';
const MISSING_AUCTION_ID = '9007199254740996';
const REDUCED_MOTION_AUCTION_ID = '9007199254741000';
// 공통 셸 검사 하나만 쓰는 ID다. 공고 조회는 web 서버의 `use cache` 뒤에 있어 다른 spec이 같은 ID를 먼저
// 열면 두 번째 응답은 지연 없이 캐시에서 오고 skeleton이 첫 조회 전에 사라진다(2026-09-16 main 회차
// 35045806415, EAT-239). 한 번만 열리는 ID여야 skeleton→본문 전환이 매번 관측된다.
const SHELL_AUCTION_ID = '9007199254740997';
const OPEN_AUCTION_ID = '5796468';
const CLOSED_AUCTION_ID = '5780681';
const LONG_HEADER_AUCTION_ID = '5796470';
const STALE_AUCTION_ID = '5796471';
const SUCCESS_RESPONSE_DELAY_MILLISECONDS = 350;
// 셸 검사는 dev 서버의 첫 route 컴파일과 세션 게이트 뒤에 skeleton이 흐르므로 350ms로는 CI runner에서
// 본문이 같은 chunk에 실려 올 수 있다. 관측 창을 넉넉히 둔다.
const SHELL_RESPONSE_DELAY_MILLISECONDS = 1_500;
// 움직임 줄이기 환경의 skeleton 검사가 본문보다 먼저 끝나게 넉넉히 늦춘다(#627). web 서버의 조회 예산이 이보다 먼저 끝나므로, 뼈대를
// 붙잡아 두는 일은 검사 쪽이 script를 막아서 한다(#1652).
const REDUCED_MOTION_RESPONSE_DELAY_MILLISECONDS = 15_000;
const OPEN_DEADLINE_OFFSET_MILLISECONDS = 24 * 60 * 60 * 1_000;
const OPEN_OPENED_OFFSET_MILLISECONDS = 27 * 60 * 60 * 1_000;
const CLOSED_DEADLINE_OFFSET_MILLISECONDS = -2 * 24 * 60 * 60 * 1_000;
const CLOSED_OPENED_OFFSET_MILLISECONDS = CLOSED_DEADLINE_OFFSET_MILLISECONDS + 3 * 60 * 60 * 1_000;

// `Date#toISOString()`은 항상 밀리초 3자리를 붙이는데, instantTextSchema는 소수부 마지막 자리가
// 0이면(트레일링 제로) 거부한다. offset 계산은 요청 시각(ms)에 의존해 밀리초가 매번 달라지므로
// 그 자리가 0으로 떨어지는 순간(10회 중 1회꼴)마다 fixture 응답이 계약 검증에서 깨진다. 초 단위로
// 내려 소수부 자체를 없애 이 경합을 구조적으로 제거한다.
function instantSecondsIso(millis: number): string {
  return new Date(Math.floor(millis / 1_000) * 1_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function auctionResponse(auctionId: string) {
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId,
      revisionId: '9007199254740995',
      externalBidId: 'fixture-opaque-id',
      displayBidNumber: null,
      title: '급식 식재료',
      status: '진행중'
    },
    organization: { organizationId: '3101', name: '창원 남산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-08-30T00:00:00Z',
      deadlineAt: null,
      openedAt: null
    },
    pricing: {
      baseAmount: { amount: '1234567890.50', currency: 'KRW' },
      plannedAmount: null
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '9007199254740997',
      normalizedRecordId: '9007199254740999',
      contentSha256: 'a'.repeat(64)
    },
    terms: COHORT_TERMS,
    location: COHORT_LOCATION,
    classification: COHORT_CLASSIFICATION,
    participation: null,
    latestObservation: { state: 'reflected' }
  });
}

// rail 상태(진행 중)는 응답 시각과 마감·개찰의 상대 위치로만 판정된다(EAT-36). 고정 시각을 쓰면 테스트를
// 실행하는 날짜가 마감을 지나는 순간부터 배너 문장이 바뀌어 폭 검사가 흔들린다. 요청을 받은 순간 기준
// +1일(마감)·+1일 3시간(개찰)으로 매번 다시 계산해 진행 중 상태를 항상 재현한다.
function openAuctionResponse(auctionId: string) {
  const now = Date.now();
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId,
      revisionId: '5796469',
      externalBidId: 'fixture-open-opaque-id',
      displayBidNumber: null,
      title: '창원 남산초등학교 축산물 구매',
      status: '진행중'
    },
    organization: { organizationId: '3101', name: '창원 남산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-09-01T00:00:00Z',
      deadlineAt: instantSecondsIso(now + OPEN_DEADLINE_OFFSET_MILLISECONDS),
      openedAt: instantSecondsIso(now + OPEN_OPENED_OFFSET_MILLISECONDS)
    },
    pricing: {
      baseAmount: { amount: '2761700.00', currency: 'KRW' },
      plannedAmount: null
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '9007199254740997',
      normalizedRecordId: '9007199254740999',
      contentSha256: 'a'.repeat(64)
    },
    terms: COHORT_TERMS,
    location: COHORT_LOCATION,
    classification: COHORT_CLASSIFICATION,
    // 목록 관측 BID_CNT다. 요청 30분 전 4곳, 25시간 전 2곳이라 상세가 "…기준 · (그 날짜) 대비 +2"를 그린다.
    // 두 관측이 25시간 떨어져 있어 KST 달력일이 반드시 달라지고, 표시된 비교 날짜가 최신 날짜와 다른지 볼 수 있다.
    participation: {
      latest: { bidCount: 4, observedAt: instantSecondsIso(now - 30 * 60 * 1000) },
      dayEarlier: { bidCount: 2, observedAt: instantSecondsIso(now - 25 * 60 * 60 * 1000) }
    },
    latestObservation: { state: 'reflected' }
  });
}

// 이미 공개된 공고의 더 늦은 관측이 발행에서 제외돼 옛 revision이 남은 공고다(ADR 0061 결정 5). 헤더가 그 사실을
// 문장으로 말하는지 본다. 코호트는 진행 중 공고와 같아 분석 조회가 그대로 채워진다.
function staleAuctionResponse(auctionId: string) {
  const open = openAuctionResponse(auctionId);
  return auctionV1ResponseSchema.parse({
    ...open,
    latestObservation: {
      state: 'not-reflected',
      excludedObservedAt: '2026-09-28T05:10:00Z',
      reflectedObservedAt: '2026-09-27T23:40:00Z'
    }
  });
}

// 운영에서 관측된 긴 헤더 재료다(EAT-82). 기관명이 길고 품목 라벨이 쉼표로 이어진 여러 품목이면 헤더 칩 줄이
// 768폭 근거 열을 넘겨 문서를 가로로 밀었다. 남산초 코호트는 그대로 두어 과거 회차·비교집단 fixture가 같은
// 조회로 채워지게 하고 헤더 재료만 바꾼다.
function longHeaderAuctionResponse(auctionId: string) {
  const open = openAuctionResponse(auctionId);
  return auctionV1ResponseSchema.parse({
    ...open,
    identity: {
      ...open.identity,
      externalBidId: 'fixture-long-header-opaque-id',
      displayBidNumber: 'E260818-651960-0',
      title: '금정구종합사회복지관식자재납품업체 선정입찰공고'
    },
    classification: { itemLabel: '농산물 , 수산물 , 육류 , 가공식품 , 김치류 , 곡류 , 가금류' }
  });
}

// 개찰 완료 rail 상태도 같은 이유로 요청 시각 기준 상대 오프셋으로 매번 다시 계산한다(마감 −2일,
// 개찰 −2일+3시간, 둘 다 과거라 항상 개찰 완료로 판정된다).
function closedAuctionResponse(auctionId: string) {
  const now = Date.now();
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId,
      revisionId: '5780682',
      externalBidId: 'fixture-closed-opaque-id',
      displayBidNumber: null,
      title: '개찰 완료 공고',
      status: '낙찰'
    },
    organization: { organizationId: '3101', name: '창원 남산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-08-10T00:00:00Z',
      deadlineAt: instantSecondsIso(now + CLOSED_DEADLINE_OFFSET_MILLISECONDS),
      openedAt: instantSecondsIso(now + CLOSED_OPENED_OFFSET_MILLISECONDS)
    },
    pricing: {
      baseAmount: { amount: '2761700.00', currency: 'KRW' },
      plannedAmount: null
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '9007199254740997',
      normalizedRecordId: '9007199254740999',
      contentSha256: 'a'.repeat(64)
    },
    terms: COHORT_TERMS,
    location: COHORT_LOCATION,
    classification: COHORT_CLASSIFICATION,
    // 마감 직전 관측 하나만 남은 개찰 완료 공고다. 하루 전 관측이 없으면 증감을 그리지 않는다.
    participation: {
      latest: {
        bidCount: 13,
        observedAt: instantSecondsIso(now + CLOSED_DEADLINE_OFFSET_MILLISECONDS - 10 * 60 * 1000)
      },
      dayEarlier: null
    },
    latestObservation: { state: 'reflected' }
  });
}

function auctionPath(auctionId: string): string {
  return auctionV1Operations.find.buildPath({ path: { auctionId } });
}

function problemResponse(status: 404 | 503): Response {
  const problem = auctionV1Operations.find.problemResponses[status].schema.parse(
    status === 404
      ? {
          type: 'https://eatbid.dev/problems/auction-not-found',
          title: '공고를 찾을 수 없음',
          status,
          code: 'AUCTION_NOT_FOUND',
          requestId: 'fixture-request-404'
        }
      : {
          type: 'https://eatbid.dev/problems/dependency-unavailable',
          title: '의존성을 사용할 수 없음',
          status,
          code: 'DEPENDENCY_UNAVAILABLE',
          requestId: 'fixture-request-503'
        }
  );
  return Response.json(problem, { status });
}

/** 공개 operation만 재현하며 제품 코드에서 import하지 않는 브라우저 검증 전용 서버다. */
Bun.serve({
  hostname: HOSTNAME,
  port: PORT,
  // 기본값 10초로 쉬는 연결을 먼저 닫으면, 그 연결을 다시 쓰는 Next proxy가 ECONNRESET을 500으로 바꿔 답한다. 0은 닫지 않는다.
  idleTimeout: 0,
  async fetch(request) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/health') return new Response('ok');
    // 관측·제어 경로는 계약 operation이 아니라 캐시 e2e가 쓰는 검증 표면이다. `__` 접두사로 공개
    // 경로와 겹치지 않게 두고, 요청 카운터보다 앞에 두어 제어 호출 자체가 카운트되지 않게 한다.
    if (pathname === COUNTS_PATH) return Response.json(observedCounts());
    if (pathname === LINEAGE_PATH) return Response.json(observedLineage());
    if (pathname === ACTIVATE_BUILD_PATH)
      return Response.json({ activations: activateNextBuild() });
    if (pathname === NATIONAL_ARRIVAL_PATH) return nationalArrivalResponse(request);
    if (pathname === RESET_PATH) {
      resetObservations();
      resetValueChecks();
      resetHomeSeen();
      resetNationalArrivals();
      resetAccounts();
      resetOperatorCalls();
      resetRecordLinks();
      resetCallScript({ empty: searchParams.get('call-script') === 'none' });
      return new Response(null, { status: 204 });
    }
    countRequest(pathname);
    noteOpenedAuction(request);

    // 운영자 업체 막대는 최근 본 업체를 서버에서, 검색 후보를 브라우저에서 읽고, 고른 업체를 PUT으로 남긴다(#251). 이 셋만
    // GET 문턱 앞에 둔다 — 뒤에 두면 남기기가 405로 돌아와 화면이 "남기지 못했어요"를 띄운 채로만 검증된다.
    const operatorFirms = operatorFirmsResponse(request);
    if (operatorFirms) return operatorFirms;

    // 업체와의 통화 기록(#1689)은 담기·차례·맡기·번호를 쓰기로 보내므로 GET 문턱 앞에 둔다.
    const recordLink = recordLinkResponse(request);
    if (recordLink) return recordLink;
    const operatorCall = await operatorCallResponse(request);
    if (operatorCall) return operatorCall;

    // 운영자 성적 화면의 다시 계산한 성적 칸은 확인 대상 목록·성적을 읽고 넣기·빼기를 POST로 보낸다(#444). 넣기가 GET 문턱에
    // 막히지 않게 여기 둔다.
    const valueCheck = valueCheckResponse(request);
    if (valueCheck) return valueCheck;

    // 공고 상세는 추천이 어느 방식의 값인지를 결과 화면과 같은 경로로 묻는다(#1510).
    const valueSource = valueSourceResponse(request);
    if (valueSource) return valueSource;

    // 결과 펼침판(#1180)은 새 홈과 같은 계정을 쓰고, 달 구간을 물은 요청에만 답한다.
    const resultBoard = await resultBoardResponse(request);
    if (resultBoard) return resultBoard;

    // 새 홈(#1179)은 `fixture-home-` 계정에만 답한다. 새 결과 확인이 POST라 GET 문턱 앞에 둔다.
    const myHome = await myHomeResponse(request);
    if (myHome) return myHome;

    // 전국 개찰(#1453)도 새 홈과 같은 계정을 쓴다.
    const openings = openingsResponse(request);
    if (openings) return openings;

    // 새 넣을 공고(#1249)는 `fixture-work-` 계정에만 답한다.
    const myWork = await myWorkResponse(request);
    if (myWork) return myWork;

    // 내 계정(#1250)은 `fixture-account-` 계정에 답하고, 문의 연락처와 연락받을 번호는 로그인한 모든 계정에 답한다. 등록·빼기·번호 저장이 쓰기라
    // GET 문턱 앞에 둔다.
    const myAccount = await myAccountResponse(request);
    if (myAccount) return myAccount;

    if (request.method !== 'GET') return new Response(null, { status: 405 });

    // 로그인 게이트가 걸린 뒤로 업무 화면은 세션 계약을 먼저 읽는다. 이 fixture가 답하지 않으면
    // 모든 스위트가 화면이 아니라 게이트에서 멈춘다.
    const session = sessionResponse(request);
    if (session) return session;

    // 모든 화면 위 머리 찾기 칸이다(#938). 판이 열릴 때 브라우저가 읽는다.
    const headSearch = headSearchResponse(request);
    if (headSearch) return headSearch;

    // 업체 찾기·업체 상세다(#1005). 업체 화면 플래그가 켜진 web만 읽는다.
    const firm = firmResponse(request);
    if (firm) return firm;

    // 고객 목록과 고객 한 명 화면이 함께 읽는 체험 계정의 번호다(#1698).
    const operatorTrialAccount = operatorTrialAccountResponse(request);
    if (operatorTrialAccount) return operatorTrialAccount;

    // 자리 화면(#1600)은 자기 세션 쿠키에만 답한다. 다른 운영자에게는 아래 끊김 응답기가 계속 503을 낸다.
    const operatorSeats = operatorSeatsResponse(request);
    if (operatorSeats) return operatorSeats;

    // 업체 찾기(#1676)도 자기 세션 쿠키에만 답한다.
    const operatorFirmList = operatorFirmListResponse(request);
    if (operatorFirmList) return operatorFirmList;

    // 운영 고객 한 명(번호 7)은 사업장 표의 `성적 보기`가 운영 업체 성적 자리로 가는지 보려고 성공으로 답한다(#1176). 다른 번호는
    // 아래 끊김 응답기가 계속 맡으므로 이 응답기를 그 앞에 둔다.
    const operatorCustomer = operatorCustomerResponse(request);
    if (operatorCustomer) return operatorCustomer;

    // 운영 화면 셋은 읽기가 끊긴 경우만 검사한다(#450). 오류 경계가 운영 탭과 위 머리를 남기는지 보려는 것이다.
    const operatorAdminFailure = operatorAdminFailureResponse(request);
    if (operatorAdminFailure) return operatorAdminFailure;

    // 설정 화면은 세션 다음에 등록 사업자 목록을 읽는다. 서버가 읽어 넘긴 목록이 첫 페인트에 있는지
    // 보려면 이 응답이 있어야 한다.
    const businesses = myBusinessesResponse(request);
    if (businesses) return businesses;

    // 결과·성적 화면은 연결된 사업장마다 공고 장부 12달을 읽는다.
    const ledger = auctionLedgerResponse(request);
    if (ledger) return ledger;

    // 지역 상세는 조건이 걸린 요약·달마다 숫자가 든 분포·학교 표·낙찰 업체 표를 더 읽는다(#930). 아래 응답기보다 먼저 답한다.
    const areaDetail = areaDetailFixtureResponse(request);
    if (areaDetail) return areaDetail;

    // 지역 상세는 전국 지역과 고른 지역의 요약·분포·내 성적도 읽는다.
    const analysisAreas = analysisAreasFixtureResponse(request);
    if (analysisAreas) return analysisAreas;

    // 학교 상세 지난 공고 그림은 전국 낙찰 옅은 점을 켰을 때 읽는다(#1044).
    const nationalPoints = nationalAwardPointsResponse(request);
    if (nationalPoints) return nationalPoints;

    // 운영자 성적 화면은 고른 업체의 장부 12달을 읽는다(#403·#444).
    const firmLedger = operatorFirmLedgerResponse(request);
    if (firmLedger) return firmLedger;

    // 새 공고 상세(#1181·#1183)의 학교(43)와 공고(93xx)다. 학교 화면의 응답기보다 먼저 답한다.
    const auctionBoard = auctionBoardResponse(request);
    if (auctionBoard) return auctionBoard;

    // 학교 화면(#315)은 숫자 기관 id로 그 학교 공고 장부 12달을 한 번 읽는다.
    const organizationLedger = organizationLedgerResponse(request);
    if (organizationLedger) return organizationLedger;

    // 지역 상세 낙찰 점(#930)이다.
    const areaPoints = areaDetailPointsResponse(request);
    if (areaPoints) return areaPoints;

    // 하한선 자리는 지역 목록·공고별 하한선·내 사업자 투찰 셋을 함께 읽는다.
    const floorLines = floorLinesResponse(request);
    if (floorLines) return floorLines;

    // 넣을 공고(W2)는 사업장 지역 기준 목록·조건 건수·바뀐 줄·수집 표지를 읽는다. 둘러보기(`firm`)만 아래 옛 응답기가 답한다.
    // 새 홈 계정이 읽는 같은 조회는 전국 칸 응답기가 먼저 답한다(#1182).
    const nationalHome = await nationalHomeResponse(request);
    if (nationalHome) return nationalHome;
    const workBoard = workBoardFixtureResponse(request);
    if (workBoard) return workBoard;
    const myResults = myResultsFixtureResponse(request);
    if (myResults) return myResults;

    // 넣을 공고는 공고 한 장과 등록 사업장 목록을 읽는다.
    const bidBoard = myBidBoardResponse(request);
    if (bidBoard) return bidBoard;

    // 목록 경로는 `:auctionId` 경로보다 앞에서 본다. 경로가 다르므로 순서는 읽기 편의일 뿐이다.
    const openAuctions = openAuctionsResponse(request);
    if (openAuctions) return openAuctions;

    // 오늘 화면은 목록과 요약을 나란히 읽고 요약 실패는 삼키지 않는다. 이 응답이 없으면 화면이
    // 목록이 아니라 오류 경계에서 멈춘다.
    const openAuctionSummary = openAuctionSummaryResponse(request);
    if (openAuctionSummary) return openAuctionSummary;

    // 명단은 `:auctionId/roster`라 상세 경로와 구별되지만, 상세 분기가 pathname 완전 일치이므로 앞에 둔다.
    const roster = auctionRosterResponse(request);
    if (roster) return roster;
    const itemCells = auctionItemCellsResponse(request);
    if (itemCells) return itemCells;

    const openingAuction = openingAuctionResponse(request);
    if (openingAuction) return openingAuction;
    if (pathname === auctionPath(SUCCESS_AUCTION_ID)) {
      await Bun.sleep(SUCCESS_RESPONSE_DELAY_MILLISECONDS);
      return Response.json(auctionResponse(SUCCESS_AUCTION_ID));
    }
    if (pathname === auctionPath(REDUCED_MOTION_AUCTION_ID)) {
      await Bun.sleep(REDUCED_MOTION_RESPONSE_DELAY_MILLISECONDS);
      return Response.json(auctionResponse(REDUCED_MOTION_AUCTION_ID));
    }
    if (pathname === auctionPath(SHELL_AUCTION_ID)) {
      await Bun.sleep(SHELL_RESPONSE_DELAY_MILLISECONDS);
      return Response.json(auctionResponse(SHELL_AUCTION_ID));
    }
    if (pathname === auctionPath(OPEN_AUCTION_ID))
      return Response.json(openAuctionResponse(OPEN_AUCTION_ID));
    if (pathname === auctionPath(CLOSED_AUCTION_ID))
      return Response.json(closedAuctionResponse(CLOSED_AUCTION_ID));
    if (pathname === auctionPath(LONG_HEADER_AUCTION_ID))
      return Response.json(longHeaderAuctionResponse(LONG_HEADER_AUCTION_ID));
    if (pathname === auctionPath(STALE_AUCTION_ID))
      return Response.json(staleAuctionResponse(STALE_AUCTION_ID));
    if (pathname === auctionPath(FAILURE_AUCTION_ID)) return problemResponse(503);
    if (pathname === auctionPath(MISSING_AUCTION_ID)) return problemResponse(404);

    // 분석판은 공고를 읽은 직후 기본 조건의 시간축을 함께 읽는다. 이 응답이 없으면 화면이 조건 막대가
    // 아니라 오류 경계에서 멈춘다(2026-09-18 CI 회차 35288060366).
    const timeSeries = analysisTimeSeriesResponse(request);
    if (timeSeries) return timeSeries;

    // 분포도 서버 렌더에서 시간축과 함께 읽는다. 없으면 화면 전체가 오류 경계로 간다(2026-09-27 CI 회차 36284600794).
    const distribution = analysisDistributionResponse(request);
    if (distribution) return distribution;

    return new Response(null, { status: 404 });
  }
});
