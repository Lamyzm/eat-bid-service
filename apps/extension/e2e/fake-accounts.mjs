/**
 * @module 책임: 가짜 Server의 계정들을 소유한다 — 사업장이 1·3·10·14곳인 계정의 사업장, 공고마다의 값과 기록, 최근 1년, 오늘 넣을 공고. 확정 시안(PDR-0047)과
 * 나란히 놓고 볼 수 있게 시안과 같은 숫자를 쓴다. 업체·학교 이름과 번호는 모두 지어낸 것이다. 본문은 계약 schema로 parse해 진짜 계약과 어긋나면 멈춘다.
 */
import { businessBidValueV1ResponseSchema, myBusinessesV1ResponseSchema, myPanelNoticeV1ResponseSchema, myPanelTodayV1ResponseSchema } from "@eatbid/contracts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const instant = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/u, "Z");
const percent = (value) => ({ value, unit: "percentage-points" });
const krw = (amount) => ({ amount: `${amount}.00`, currency: "KRW" });
/** Server처럼 `올림(기초금액 × % / 100)`이다. 넷째 자리까지의 정수로 셈해 떨어지는 값에 1원이 붙지 않는다. */
const wonOf = (base, rate) => Math.ceil((base * Math.round(rate * 10_000)) / 1_000_000);
const rated = (base, rate) => ({ rate: percent(rate.toFixed(4)), amount: krw(wonOf(base, rate)) });

const TEN = ["가나푸드", "다라푸드", "해들푸드", "마루식품", "고운축산", "여울식품", "다솜푸드", "한결유통", "새들식품", "바로유통"];
const NAMES = {
  1: ["소담푸드"],
  3: ["이든식품", "나래푸드", "큰들유통"],
  10: TEN,
  14: [...TEN, "보름미트", "하늘채식품", "밀알유통", "새봄푸드"],
};
/** 넣은 것을 확인한 사업장이다. */
const ENTERED = { 1: [], 3: ["이든식품", "나래푸드"], 10: TEN.slice(0, 9), 14: [...TEN.slice(0, 9), "하늘채식품", "새봄푸드"] };
const ADVICE = { 바로유통: 89.804, 보름미트: 90.104, 큰들유통: 90.281, 소담푸드: 89.678, 고운축산: 90.542, 마루식품: 90.839 };

/** 달마다 [내 낙찰, eatbid 값의 낙찰]이다. */
const YEARS = {
  바로유통: [[0, 0, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1], [0, 1, 2, 1, 1, 2, 0, 1, 2, 2, 2, 2]],
  보름미트: [[0, 1, 1, 2, 1, 1, 0, 1, 2, 1, 2, 1], [1, 1, 2, 1, 2, 1, 0, 1, 3, 2, 2, 1]],
  소담푸드: [[1, 1, 2, 4, 3, 3, 1, 1, 4, 3, 3, 2], [1, 1, 2, 3, 3, 2, 1, 1, 4, 4, 3, 3]],
  큰들유통: [[0, 1, 1, 2, 1, 2, 1, 1, 3, 2, 3, 1], [1, 1, 2, 2, 1, 2, 0, 1, 2, 3, 2, 1]],
  고운축산: [[1, 1, 4, 3, 2, 4, 2, 1, 3, 5, 2, 5], [2, 2, 3, 6, 3, 4, 2, 3, 6, 4, 8, 7]],
  마루식품: [[1, 1, 3, 4, 4, 4, 1, 4, 3, 5, 5, 3], [1, 2, 5, 6, 4, 5, 2, 2, 6, 7, 5, 7]],
  가나푸드: [[1, 2, 4, 4, 9, 6, 2, 4, 7, 7, 9, 7], [1, 3, 5, 10, 9, 10, 2, 4, 7, 5, 12, 12]],
  한결유통: [[8, 12, 15, 11, 10, 14, 12, 9, 13, 10, 12, 15], [11, 15, 12, 14, 12, 10, 15, 12, 11, 13, 15, 12]],
  다솜푸드: [[0, 1, 2, 2, 3, 1, 1, 2, 4, 2, 3, 3], [2, 2, 5, 4, 4, 3, 1, 2, 5, 3, 5, 6]],
};

const AWARDS_90 = [["11-24", "참빛축산", 90.876], ["10-27", "다온미트", 90.312], ["09-22", "늘푸른축산", 90.122], ["08-27", "푸른들유통", 89.761], ["07-14", "가나푸드", 89.512]];
const AWARDS_88 = [88.857, 88.305, 88.119, 87.766, 87.523].map((rate, index) => [AWARDS_90[index][0], AWARDS_90[index][1], rate]);
const AWARDS_PROCESSED = [["11-17", "돌담길식품", 89.655], ["10-20", "도담식품", 90.018], ["09-15", "가람미트", 89.431], ["08-25", "한솔미트", 90.204], ["07-08", "도담식품", 89.872]];

/** 공고번호마다의 공고다. `closesIn`은 계정을 켠 때부터 마감까지다. */
const NOTICES = {
  "E261231-000001-0": { auctionId: "3000001", school: "가온중학교", item: "육류", floor: "90.000", base: 5_680_000, closesIn: 18 * MINUTE, awards: AWARDS_90, valued: true },
  "E261231-000002-0": { auctionId: "3000002", school: "모아들초등학교", item: "가공식품", floor: "90.000", base: 5_513_000, closesIn: 3 * HOUR + 18 * MINUTE, awards: AWARDS_PROCESSED, missing: "not-computed", entered: [] },
  "E261231-000003-0": { auctionId: "3000003", school: "달맞이초등학교", item: "육류", floor: "88.000", base: 2_979_000, closesIn: 18 * MINUTE, awards: AWARDS_88, missing: "not-offered", entered: TEN.slice(0, 6) },
  "E261231-000004-0": { auctionId: "3000004", school: "가온중학교", item: "육류", floor: "90.000", base: 5_680_000, closesIn: -3 * HOUR, awards: AWARDS_90, opened: true },
};

/** 마감까지 남은 시간(시간 단위), 학교, 품목, 하한율, 넣은 사업장 수다. */
const TODAY = [
  [1, "가온중학교", "육류", 90, 9], [1, "들마루초등학교", "육류", 90, 8], [1, "솔바람중학교", "육류", 90, 7], [1, "은물결초등학교", "육류", 90, 7], [1, "새움들고등학교", "육류", 90, 7], [1, "달맞이초등학교", "육류", 88, 6],
  [2, "별마당초등학교", "육류", 90, 0], [2, "꽃내중학교", "육류", 90, 0], [2, "늘찬고등학교", "육류", 90, 0], [2, "도란초등학교", "육류", 90, 0],
  [4, "다림중학교", "육류", 90, 0], [4, "모아들초등학교", "가공식품", 90, 0], [5, "물빛고등학교", "육류", 90, 0], [5, "바람골초등학교", "육류", 88, 0],
  [6, "여우내중학교", "육류", 90, 0], [6, "온새암초등학교", "육류", 90, 0], [7, "잔별유치원", "육류", 90, 0], [7, "해오름중학교", "육류", 90, 0],
];

const BUILD = { buildId: "7", sourceReleaseId: null, calcVersion: "fake-1", computedAt: null, coverage: null, regionScheme: null };

/** 이번 달까지 열두 달이다. `linked`가 거짓이면 투찰 기록을 찾지 못한 사업장이다. */
export function recentYear([mine, ours], linked = true) {
  const now = new Date();
  const month = (back) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7);
  // `mine`은 견준 공고에서 센 내 낙찰이다. 넣은 공고 전체의 낙찰(`figures.won`)은 견줄 값이 없는 공고만큼 더 많다.
  const figures = (won, replay) => ({ entered: won * 6 + 1, won: won + 1, aboveFloor: won * 5, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0, replay: { kind: "counted", compared: won * 5, won: replay, inSample: 0 } });
  const sum = (list) => list.reduce((total, value) => total + value, 0);
  return {
    linked,
    total: { fromMonth: month(11), throughMonth: month(0), figures: figures(sum(mine), sum(ours)) },
    comparedWon: { total: sum(mine), months: mine.map((won, index) => ({ month: month(11 - index), won })) },
    months: mine.map((won, index) => ({ month: month(11 - index), figures: figures(won, ours[index]) })),
    meta: { asOf: instant(Date.now()), calculationVersion: "fake-1", roundSummaryBuildId: "7", replayBuildId: "7" },
  };
}

/** 오늘 넣을 공고다. `rows`는 [몇 시간 뒤 정각, 학교, 품목, 하한율, 넣은 사업장 id들]이다. */
export function todayList(rows, now = Date.now()) {
  // 정각까지 5분이 안 남았으면 다음 정각부터 센다. 시험 도중에 첫 공고가 마감해 사라지지 않는다.
  const start = Math.floor((now + 5 * MINUTE) / HOUR) * HOUR;
  return myPanelTodayV1ResponseSchema.parse({
    day: new Date(now + 9 * HOUR).toISOString().slice(0, 10),
    total: rows.length,
    notices: rows.map(([hours, school, itemLabel, floor, enteredBusinessIds], index) => ({
      auctionId: String(3_000_101 + index), organizationLabel: school, itemLabel, floorRate: percent(`${floor}.000`), closesAt: instant(start + hours * HOUR), enteredBusinessIds,
    })),
    meta: { asOf: instant(now), calculationVersion: "fake-1", snapshotBuild: BUILD, firmRoundBuild: BUILD },
  });
}

/** 등록 순서가 `order`인 사업장의 지어낸 사업자번호다. 계약이 검증번호를 보므로 끝자리를 셈해 붙인다. */
export function businessNumber(order) {
  const digits = [...String(900_001_000 + order)].map(Number);
  const sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((total, weight, index) => total + weight * digits[index], Math.floor((digits[8] * 5) / 10));
  return `${digits.join("")}${(10 - (sum % 10)) % 10}`;
}

/** 사업장 수가 `count`인 계정이다. 사업장 id는 101부터다. */
export function accountOf(count, now = Date.now()) {
  const names = NAMES[count];
  if (names === undefined) return null;
  const idOf = (name) => String(101 + names.indexOf(name));
  const idsOf = (list) => list.filter((name) => names.includes(name)).map(idOf);
  const nameOf = (businessId) => names[Number(businessId) - 101] ?? null;
  const closesAt = (notice) => instant(now + notice.closesIn + 30_000);

  const auctionOf = (notice) => ({ auctionId: notice.auctionId, organizationLabel: notice.school, title: `2027년 1월 ${notice.item} 구매`, floorRate: percent(notice.floor), closesAt: closesAt(notice) });
  const adviceOf = (name, notice) => rated(notice.base, ADVICE[name] ?? 89.804);

  return {
    businesses: myBusinessesV1ResponseSchema.parse({
      businesses: names.map((name, index) => ({ businessId: String(101 + index), businessNumber: businessNumber(index + 1), registeredAt: "2026-12-01T00:00:00Z", supplier: { kind: "linked", supplierPartyId: String(5001 + index) }, location: null, supplierLabel: name })),
    }),
    today: todayList(TODAY.map(([hours, school, item, floor, entered]) => [hours, school, item, floor, names.slice(0, Math.min(entered, names.length)).map(idOf)]), now),
    value(businessId, bidNo) {
      const notice = NOTICES[bidNo];
      const name = nameOf(businessId);
      if (notice === undefined || name === null || notice.opened) return null;
      const { rate, amount } = adviceOf(name, notice);
      return businessBidValueV1ResponseSchema.parse({
        state: "valued",
        auction: { ...auctionOf(notice), displayBidNo: bidNo },
        value: notice.missing === undefined ? { state: "value", method: "learned", position: { amount, baseRelativeRate: rate } } : { state: notice.missing },
      });
    },
    notice(businessId, bidNo) {
      const notice = NOTICES[bidNo];
      const name = nameOf(businessId);
      if (notice === undefined || name === null) return null;
      const found = {
        auction: { ...auctionOf(notice), baseAmount: krw(notice.base), openedAt: closesAt(notice) },
        pastAwards: {
          openedFrom: "2025-12-31T00:00:00Z",
          openedBefore: "2026-12-31T00:00:00Z",
          rows: notice.awards.map(([day, winnerName, rate], index) => ({ auctionId: String(9001 + index), openedAt: `2026-${day}T02:00:00Z`, winnerName, value: rated(notice.base, rate), wonBusinessId: names.includes(winnerName) ? idOf(winnerName) : null })),
        },
        meta: { asOf: instant(now), calculationVersion: "fake-1", roundSummaryBuildId: "7", replayBuildId: "7" },
        pass: "active",
        itemLabel: notice.item,
        enteredBusinessIds: idsOf(notice.entered ?? ENTERED[count]),
        recentYear: recentYear(YEARS[name] ?? YEARS["바로유통"]),
      };
      if (!notice.opened) return myPanelNoticeV1ResponseSchema.parse({ state: "open", ...found });
      return myPanelNoticeV1ResponseSchema.parse({
        state: "opened", ...found, enteredBusinessIds: names.map(idOf), outcome: "awarded", floor: rated(notice.base, 89.612), bidderCount: 27, belowFloorCount: 4,
        own: { result: "above-floor", value: rated(notice.base, 89.804), place: 3, belowFloor: false },
        winner: { name: "참빛축산", value: rated(notice.base, 89.67) },
        runnerUp: { name: "다온미트", value: rated(notice.base, 89.731) },
        eatbid: { state: "value", modelId: "k2", value: rated(notice.base, 89.804), basis: "replay", verdict: "lost" },
      });
    },
  };
}
