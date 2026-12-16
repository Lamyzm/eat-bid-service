/**
 * @module 책임: "동시 1,000명"을 화면 섞임·화면당 operation 호출로 바꾼 부하 모형을 한 곳에 둔다(ADR 0125 결정 6). k6 시나리오와
 * 결과 대조가 같은 모형을 읽는다. 셈과 가정의 근거는 `docs/operations/operation-budget.md` 4절이 소유하며, 값을 바꾸면 그 절도 함께 고친다.
 */

/** web 서버 렌더가 화면마다 부르는 공통 호출이다. React `cache()`로 요청 안 한 번씩이다. */
export const commonCalls = Object.freeze(["getCurrentSession", "listMyBusinesses"]);

/**
 * 화면마다 비율과 화면 몫 operation이다. 비율 합은 1이다. operationId는 contracts registry의 이름이고, 요청 모양은
 * `operation-mix.k6.js`의 `requestFor`가 만든다.
 */
export const webScreens = Object.freeze([
  { screen: "오늘 판", share: 0.4, calls: ["getMyBidBoard", "getMyBidBoardFacets", "listMyBidBoardArrivals", "getIntakeStatus"] },
  {
    screen: "공고 상세",
    share: 0.2,
    calls: ["findAuction", "getAuctionRoster", "getAuctionItemCells", "getMyAuctionBidValues", "getMyAuctionOutcome", "listOrganizationAwardPoints"],
  },
  { screen: "결과·장부", share: 0.15, calls: ["getMyAuctionLedger", "listMyAuctionLedgerArrivals", "listMyAreaAwards"] },
  { screen: "심화 분석·지역", share: 0.1, calls: ["getMyAreasOverview", "getAreaSummary", "getAreaDistribution", "listAreaWinners"] },
  { screen: "업체·학교", share: 0.1, calls: ["getOrganizationProfile", "listOrganizationBidders", "getMyOrganizationRecord"] },
  { screen: "계정·설정", share: 0.05, calls: ["getMyRegionPreference", "getMyReadiness"] },
]);

/** 확장이 eaT 공고 하나를 볼 때 부르는 호출이다. 세션·내 사업장은 패널이 열릴 때마다 다시 묻는다. */
export const extensionCalls = Object.freeze(["getCurrentSession", "listMyBusinesses", "getMyBusinessBidValue"]);

export const population = Object.freeze({
  /** 동시 접속(지난 5분 안에 요청을 보낸 사람) */
  concurrentUsers: 1_000,
  webShare: 0.8,
  extensionShare: 0.2,
  /** 화면 전환 간격(초). 실측 없음 — 첫 성수기 운영 로그로 고친다. */
  webThinkSeconds: 30,
  extensionThinkSeconds: 60,
  /** 마감 직전·개찰 직후의 분 단위 몰림 */
  burstFactor: 2,
});

/** 화면 단위 도착률(초당)이다. k6 constant-arrival-rate의 rate가 된다. */
export function screenRates(model = population) {
  const web = (model.concurrentUsers * model.webShare) / model.webThinkSeconds;
  const extension = (model.concurrentUsers * model.extensionShare) / model.extensionThinkSeconds;
  return { web, extension };
}

/** operation마다 예상 rps다(몰림 전). 결과 대조가 등급 몫을 보고할 때 쓴다. */
export function operationRates(model = population) {
  const { web, extension } = screenRates(model);
  const rates = new Map();
  const add = (operationId, rate) => rates.set(operationId, (rates.get(operationId) ?? 0) + rate);
  for (const call of commonCalls) add(call, web);
  for (const screen of webScreens) for (const call of screen.calls) add(call, web * screen.share);
  for (const call of extensionCalls) add(call, extension);
  return rates;
}
