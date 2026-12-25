/**
 * @module 책임: 가짜 Server가 패널 공고 기록(`getMyPanelNotice`)으로 줄 표본을 소유한다. 공고번호 하나가 확정 시안(#1390)의 상태 하나이고, 이름·공고번호·
 * 숫자는 모두 지어낸 것이다. 본문은 계약 schema로 parse해 진짜 계약과 어긋나면 서버가 뜨지 않는다.
 */
import { myPanelNoticeV1ResponseSchema } from "@eatbid/contracts";

const DAY = 24 * 60 * 60 * 1000;
/** 서버가 뜬 때부터 사흘 남은 마감이다. 고정한 날짜는 지나고 나면 남은 시간이 사라진다. */
export const OPEN_CLOSES_AT = new Date(Math.floor(Date.now() / 60_000) * 60_000 + 3 * DAY + 10 * 60_000).toISOString().replace(".000Z", "Z");
const PAST_CLOSES_AT = "2026-12-09T01:00:00Z";

const percent = (value) => ({ value, unit: "percentage-points" });
const rated = (rate, amount) => ({ rate: percent(Number(rate).toFixed(4)), amount: { amount: `${amount}.00`, currency: "KRW" } });

const PAST_90 = [
  ["2026-11-20", "라마식품", "88.912", "3520916"],
  ["2026-10-22", "마바식품", "89.104", "3528519"],
  ["2026-09-24", "라마식품", "88.655", "3510738"],
  ["2026-08-21", "바사유통", "89.330", "3537468"],
  ["2025-12-18", "마바식품", "88.780", "3515688"],
];
const PAST_88 = [["2026-11-20", "라마식품", "87.214", "3453675"]];

const pastAwards = (rows) => ({
  openedFrom: "2025-12-25T00:00:00Z",
  openedBefore: "2026-12-25T00:00:00Z",
  rows: rows.map(([day, winnerName, rate, amount], index) => ({ auctionId: String(9001 + index), openedAt: `${day}T02:00:00Z`, winnerName, value: rated(rate, amount) })),
});
const META = { asOf: "2026-12-25T00:00:00Z", calculationVersion: "panel-notice-test", roundSummaryBuildId: null, replayBuildId: null };
const notice = (closesAt, floorRate = "90.000", past = PAST_90) => ({
  auction: {
    auctionId: "2797346",
    organizationLabel: "가온중학교",
    title: "2027년 1월 육류 구매",
    baseAmount: { amount: "3960000.00", currency: "KRW" },
    floorRate: percent(floorRate),
    closesAt,
    openedAt: closesAt,
  },
  pastAwards: pastAwards(past),
  meta: META,
});

const OURS = rated("88.4630", "3503135");
const MINE = rated("89.4191", "3541000");
const eatbid = (over = {}) => ({ state: "value", modelId: "k2", value: OURS, ...over });

const waiting = (over = {}) => ({
  state: "waiting",
  ...notice(PAST_CLOSES_AT),
  rosterExpectedAt: "2026-12-09T02:20:00Z",
  bid: MINE,
  eatbid: eatbid({ basis: "served-before-close" }),
  ...over,
});
const opened = (over = {}) => ({
  state: "opened",
  ...notice(PAST_CLOSES_AT),
  outcome: "awarded",
  floor: rated("88.300", "3496680"),
  bidderCount: 27,
  belowFloorCount: 4,
  own: { result: "above-floor", value: MINE, place: 6, belowFloor: false },
  winner: { name: "라마식품", value: rated("88.619", "3509313") },
  runnerUp: { name: "마바식품", value: rated("88.640", "3510144") },
  eatbid: eatbid({ basis: "replay", verdict: "won" }),
  ...over,
});

export const PANEL_NOTICES = new Map(
  Object.entries({
    "E261204-702470-0": { state: "open", ...notice(OPEN_CLOSES_AT) },
    "E261204-702471-0": { state: "open", ...notice(OPEN_CLOSES_AT) },
    "E261204-702472-0": { state: "open", ...notice(OPEN_CLOSES_AT) },
    "E261204-702473-0": { state: "open", ...notice(OPEN_CLOSES_AT, "88.000", PAST_88) },
    "E261204-702475-0": { state: "open", ...notice(OPEN_CLOSES_AT, "90.000", []) },
    "E261204-702474-0": { state: "open", ...notice(OPEN_CLOSES_AT, "88.000", []) },
    // 마감했고 명단이 아직 없다. 넣은 공고, 넣은 기록이 없는 공고, 값도 없는 공고다.
    "E261204-702480-0": waiting(),
    "E261204-702481-0": waiting({ bid: null }),
    "E261204-702482-0": waiting({ bid: null, eatbid: { state: "none", reason: "not-offered" } }),
    "E261204-702483-0": waiting({ bid: null, eatbid: { state: "none", reason: "not-computed" } }),
    // 개찰했다.
    "E261204-702490-0": opened(),
    "E261204-702491-0": opened({ eatbid: eatbid({ value: rated("88.703", "3512639"), basis: "replay", verdict: "lost" }) }),
    "E261204-702492-0": opened({ floor: rated("88.512", "3505076"), eatbid: eatbid({ basis: "replay", verdict: "below-floor" }) }),
    "E261204-702493-0": opened({ own: { result: "won", value: rated("88.619", "3509313"), place: 1, belowFloor: false }, winner: { name: "해들푸드", value: rated("88.619", "3509313") } }),
    "E261204-702494-0": opened({ own: { result: "below-floor", value: rated("88.100", "3488760"), place: null, belowFloor: true } }),
    "E261204-702495-0": opened({ own: null }),
    "E261204-702496-0": opened({ outcome: "failed", own: { result: "failed", value: MINE, place: null, belowFloor: null }, winner: null, runnerUp: null, floor: null, belowFloorCount: null, eatbid: eatbid({ basis: "at-close", verdict: null }) }),
    // 이름표가 선 아래 양 끝에 함께 서는 긴 상호다. 좁은 패널에서 겹치지 않는지 본다.
    "E261204-702487-0": opened({ own: null, winner: { name: "라마바사식품유통", value: rated("88.350", "3498660") }, runnerUp: { name: "마바사아축산식품", value: rated("88.900", "3520440") } }),
    "E261204-702488-0": opened({ own: { result: "above-floor", value: rated("88.700", "3512520"), place: 3, belowFloor: false }, winner: { name: "라마바사식품유통", value: rated("88.900", "3520440") } }),
    "E261204-702497-0": { state: "cancelled", ...notice(PAST_CLOSES_AT) },
  }).map(([bidNo, body]) => [bidNo, myPanelNoticeV1ResponseSchema.parse(body)]),
);
