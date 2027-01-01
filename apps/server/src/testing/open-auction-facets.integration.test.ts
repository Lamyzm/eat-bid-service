// docker PostgreSQL이 필요한 통합 테스트이며 공용 `disposable-database.fixture.ts` harness를 그대로 쓴다. 운영 최소 권한 역할(`api`)로 읽는다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import type {
  OpenAuctionListing,
  OpenAuctionPage,
  OpenAuctionQuery,
} from "../modules/procurement/application/open-auction-reader";
import type { OpenAuctionFacetsRecord, OpenAuctionSummaryQuery } from "../modules/procurement/application/open-auction-summary-reader";
import { DrizzleOpenAuctionReader } from "../modules/procurement/infrastructure/drizzle/drizzle-open-auction-reader";
import { DrizzleOpenAuctionSummaryReader } from "../modules/procurement/infrastructure/drizzle/drizzle-open-auction-summary-reader";
import {
  CHANGWON,
  FACETS_NOW,
  FACETS_TODAY,
  GIMHAE,
  GYEONGBUK_ALL,
  GYEONGNAM_ALL,
  NO_WHOLE_AREA,
  OPEN_FACET_IDS,
  OPENS_AT_8001,
  POHANG,
  itemReadingFacetsDatabase,
  openAuctionFacetsDatabase,
} from "../../fixtures/open-auction-facets.fixture";

const NOW = Temporal.Instant.from(FACETS_NOW);
const { withDatabase, expectOwnedContainersCleanedUp } = openAuctionFacetsDatabase;

/** 칩·막대·단추가 거는 거름이다. 목록과 요약이 같은 이름으로 받는다. */
type Narrowing = Partial<Pick<OpenAuctionQuery,
  | "floorRateFilter"
  | "changeKindFilter"
  | "announcedOnKst"
  | "closesOnKst"
  | "closesHourKst"
  | "eligibilityAreaCodeValueIds"
  | "excludeUnknownEligibility"
  | "seatAreaCodeValueIds"
  | "itemAtoms"
  | "includeUnknownItem"
  | "withItemReadings"
  | "searchText"
  | "searchWords"
>>;

const listBase: OpenAuctionQuery = {
  asOf: NOW,
  sidoCodeValueId: null,
  sigunguCodeValueIds: null,
  includeUnknownRegion: false,
  eligibilityAreaCodeValueIds: null,
  itemAtoms: null,
  includeUnknownItem: false,
  searchText: null,
  onlyWithoutBids: false,
  closesWithinHours: null,
  closesOnKst: null,
  announcedOnKst: null,
  baseAmountMin: null,
  baseAmountMax: null,
  cursor: null,
  limit: 50,
};

function summaryQuery(narrowing: Narrowing, areaSet: readonly bigint[] | null = null): OpenAuctionSummaryQuery {
  return {
    asOf: NOW,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds: null,
    itemAtoms: null,
    includeUnknownItem: false,
    searchText: null,
    baseAmountMin: null,
    baseAmountMax: null,
    calendarFrom: FACETS_TODAY,
    calendarTo: FACETS_TODAY,
    ...narrowing,
    facets: { day: FACETS_TODAY, areaCodeValueIds: areaSet, areaWithSido: true },
  };
}

function pageOf(listing: OpenAuctionListing): OpenAuctionPage {
  if (listing.kind !== "page") throw new Error(`expected a page but got ${listing.kind}`);
  return listing.page;
}

/**
 * 지금 화면 상태(`current`)에서 facet 하나하나를 눌렀을 때의 목록 수를 facet 수와 맞댄다. 칸 하나를 누르면 그 칸의 거름만 바뀌고 나머지는 그대로다
 * — facet 수가 "자기 칸만 뺀 집합"에서 센 수인 이유다.
 */
async function expectFacetsMatchList(
  lists: DrizzleOpenAuctionReader,
  summaries: DrizzleOpenAuctionSummaryReader,
  current: Narrowing,
  areaSet: readonly bigint[],
): Promise<OpenAuctionFacetsRecord> {
  const facets = (await summaries.summarizeOpen(summaryQuery(current, areaSet))).facets;
  if (facets === undefined) throw new Error("facets를 물었는데 없다");
  const count = async (narrowing: Narrowing) => pageOf(await lists.listOpen({ ...listBase, ...current, ...narrowing })).sampleCount;
  const checks: [string, number, number][] = [];
  const check = async (label: string, facet: number, narrowing: Narrowing) => { checks.push([label, facet, await count(narrowing)]); };

  for (const entry of facets.floorRates) await check(`하한율 ${entry.floorRate}`, entry.count, { floorRateFilter: entry.floorRate });
  for (const entry of facets.changeKinds) await check(`게시 ${entry.changeKind}`, entry.count, { changeKindFilter: entry.changeKind });
  await check("오늘 올라온", facets.announcedToday, { announcedOnKst: FACETS_TODAY });
  for (const entry of facets.closingDays) await check(`마감 ${entry.day}`, entry.count, { closesOnKst: entry.day, closesHourKst: null });
  for (const [hour, value] of facets.closingHours.counts.entries()) {
    await check(`마감 ${facets.closingHours.day} ${hour}시`, value, { closesOnKst: facets.closingHours.day, closesHourKst: hour });
  }
  // 지역 칩은 그 지역을 잡은 서로 다른 공고 수다. 지역 모름 공고는 따로 세므로 `지역 모름 빼기`를 켠 목록과 같다.
  for (const entry of facets.eligibilityAreas) {
    await check(`지역 ${entry.area.label}`, entry.count, { eligibilityAreaCodeValueIds: [entry.area.codeValueId], excludeUnknownEligibility: true });
  }
  // 화면은 시군구를 고를 때 그 시도의 `전체`를 함께 켠다(ADR 0048 결정 2). 시도 전체를 더한 수는 그렇게 누른 목록의 수다(#1334).
  for (const entry of facets.eligibilityAreas) {
    const whole = facets.eligibilitySidos.find((sido) => sido.sido.code === `${entry.area.code.slice(0, 2)}000`);
    const codes = whole === undefined ? [entry.area.codeValueId] : [entry.area.codeValueId, whole.sido.codeValueId];
    await check(`지역+시도 전체 ${entry.area.label}`, entry.countWithSido ?? -1, { eligibilityAreaCodeValueIds: codes, excludeUnknownEligibility: true });
  }
  // 시도 칩을 누르면 화면은 그 시도의 지역 코드를 모두 보낸다 — 서버는 코드를 넓히지 않는다(ADR 0048 결정 2).
  for (const entry of facets.eligibilitySidos) {
    const prefix = entry.sido.code.slice(0, 2);
    const codes = facets.eligibilityAreas.filter((area) => area.area.code.startsWith(prefix)).map((area) => area.area.codeValueId);
    await check(`시도 ${entry.sido.label}`, entry.count, { eligibilityAreaCodeValueIds: codes, excludeUnknownEligibility: true });
  }
  await check("고른 지역 묶음", facets.areaSetCount ?? -1, { eligibilityAreaCodeValueIds: areaSet });
  for (const entry of facets.items) await check(`품목 ${entry.item}`, entry.count, { itemAtoms: [entry.item], includeUnknownItem: false });

  expect(checks.filter(([, facet, list]) => facet !== list)).toEqual([]);
  return facets;
}

describe("넣을 공고 칩·막대 수(facets) PostgreSQL 경계(#1246)", () => {
  test("거름이 없을 때와 여러 거름이 함께 걸렸을 때 모두 칩·막대·단추 수가 눌렀을 때의 목록 수와 같다", async () => {
    await withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const lists = new DrizzleOpenAuctionReader(database);
      const summaries = new DrizzleOpenAuctionSummaryReader(database);

      const all = pageOf(await lists.listOpen(listBase));
      expect([...all.auctions.map((auction) => auction.auctionAttemptId)].sort()).toEqual([...OPEN_FACET_IDS].sort());

      const free = await expectFacetsMatchList(lists, summaries, {}, [GIMHAE, GYEONGNAM_ALL]);
      expect(free.floorRates).toEqual([{ floorRate: "90", count: 5 }, { floorRate: "88", count: 3 }]);
      // 하한율을 모르는 공고(8004)는 두 칩에 모두 들고 따로도 센다. 거름이 그 공고를 남기기 때문이다(AGENTS 3).
      expect(free.floorRateUnobserved).toBe(1);
      expect(free.changeKinds).toEqual([{ changeKind: "rebid", count: 2 }, { changeKind: "amended", count: 1 }]);
      expect(free.announcedToday).toBe(3);
      expect(free.closingDays).toEqual([
        { day: "2026-12-23", count: 4 },
        { day: "2026-12-24", count: 1 },
        { day: "2026-12-26", count: 1 },
      ]);
      // 마감을 모르는 공고(8005)는 날 막대에 들지 않고 따로 센다. 날을 고르면 목록에서 빠진다.
      expect(free.closingUnobserved).toBe(1);
      expect(free.closingHours.counts[11]).toBe(2);
      expect(free.closingHours.counts[14]).toBe(2);
      // 많은 순이고 같으면 코드 순이다(포항 14111이 김해 15653보다 앞).
      // 셋째 칸은 그 시도의 전체 코드까지 켰을 때의 수다. 김해는 8002가 두 코드에 다 열려 3이 아니라 2이고, 창원은 경남 전체 공고(8002)가 더해져
      // 2다. 전체 코드 자신과 전체 코드가 없는 시도의 지역은 둘째 칸과 같다(#1334).
      expect(free.eligibilityAreas.map((entry) => [entry.area.codeValueId, entry.count, entry.countWithSido])).toEqual([
        [POHANG, 2, 2],
        [GIMHAE, 2, 2],
        [GYEONGBUK_ALL, 1, 1],
        [GYEONGNAM_ALL, 1, 1],
        [CHANGWON, 1, 2],
        [NO_WHOLE_AREA, 1, 1],
      ]);
      // 경남은 8001·8002·8003, 경북은 8005·8006이다. 지역이 둘인 8002·8006을 시도마다 한 번만 센다 — 지역 수를 더하면 4와 3이 된다.
      expect(free.eligibilitySidos.map((entry) => [entry.sido.code, entry.count, entry.shapeKeys])).toEqual([
        ["14000", 2, []],
        ["15000", 3, ["south-gyeongsang"]],
      ]);
      expect(free.eligibilityUnobserved).toBe(2);
      // 김해·경남 전체 묶음은 8001·8002 둘과 지역 모름 둘이다(기본은 모름을 남긴다).
      expect(free.areaSetCount).toBe(4);
      expect(free.itemUnobserved).toBe(1);

      const narrowed = await expectFacetsMatchList(lists, summaries, {
        floorRateFilter: "90",
        closesOnKst: FACETS_TODAY,
        eligibilityAreaCodeValueIds: [GIMHAE, GYEONGNAM_ALL],
        excludeUnknownEligibility: true,
        itemAtoms: ["육류"],
      }, [GIMHAE, GYEONGNAM_ALL]);
      // 지역 모름 빼기를 켜면 묶음 수도 모름을 뺀다.
      expect(narrowed.areaSetCount).toBe(2);

      // 묻지 않은 조회는 지역 칸에 그 자리 자체가 없다. 옛 화면이 받던 응답과 같다.
      const plain = (await summaries.summarizeOpen({ ...summaryQuery({}), facets: { day: FACETS_TODAY, areaCodeValueIds: null } })).facets;
      expect(plain?.eligibilityAreas.map((entry) => [entry.area.codeValueId, entry.count])).toEqual(
        free.eligibilityAreas.map((entry) => [entry.area.codeValueId, entry.count]),
      );
      expect(plain?.eligibilityAreas.some((entry) => "countWithSido" in entry)).toBe(false);

      // 계정이 값을 받는 자리로 좁히면 모든 칸이 그 안에서만 세고, 어느 칩을 눌러도 자리 밖 공고와 지역 모름 공고가 돌아오지 않는다(ADR 0156 결정 8).
      const seat = { seatAreaCodeValueIds: [GIMHAE, GYEONGNAM_ALL] };
      const seated = await expectFacetsMatchList(lists, summaries, seat, [GIMHAE, GYEONGNAM_ALL]);
      expect(pageOf(await lists.listOpen({ ...listBase, ...seat })).auctions.map((auction) => auction.auctionAttemptId).sort()).toEqual([8001n, 8002n]);
      expect([seated.eligibilityUnobserved, seated.areaSetCount]).toEqual([0, 2]);
      expect((await summaries.summarizeOpen(summaryQuery(seat))).totalCount).toBe(2);
      // 사용자가 고른 지역은 자리와 함께 걸리고, 자리에 열리는 지역이 하나도 없으면 목록이 빈다.
      expect(pageOf(await lists.listOpen({ ...listBase, ...seat, eligibilityAreaCodeValueIds: [POHANG] })).sampleCount).toBe(0);
      expect(pageOf(await lists.listOpen({ ...listBase, seatAreaCodeValueIds: [] })).sampleCount).toBe(0);

      await expectFacetsMatchList(lists, summaries, { changeKindFilter: "rebid", announcedOnKst: null, closesOnKst: "2026-12-26", closesHourKst: 15 }, [POHANG]);
    });
    await expectOwnedContainersCleanedUp();
  }, 240_000);

  test("지역 모름 빼기·낱말 찾기·개찰 예정 시각은 물었을 때만 걸리고 실린다", async () => {
    await withDatabase(async ({ api }) => {
      const lists = new DrizzleOpenAuctionReader(drizzle({ client: api }));
      const ids = async (narrowing: Narrowing & { includeOpensAt?: boolean }) =>
        pageOf(await lists.listOpen({ ...listBase, ...narrowing })).auctions.map((auction) => auction.auctionAttemptId);

      // 기본은 고른 지역과 지역 모름(8004·8007)을 함께 낸다(ADR 0048 결정 3). 빼기를 켜면 고른 지역만이다.
      expect((await ids({ eligibilityAreaCodeValueIds: [GIMHAE] })).sort()).toEqual([8001n, 8002n, 8004n, 8007n]);
      expect((await ids({ eligibilityAreaCodeValueIds: [GIMHAE], excludeUnknownEligibility: true })).sort()).toEqual([8001n, 8002n]);
      // 서버는 코드를 넓히지 않는다 — 김해를 골라도 경남 전체로만 열린 공고를 끌어오지 않는다(ADR 0048 결정 2).
      expect((await ids({ eligibilityAreaCodeValueIds: [GYEONGNAM_ALL], excludeUnknownEligibility: true }))).toEqual([8002n]);

      // 낱말 찾기는 낱말이 모두 들어 있어야 맞고 순서를 보지 않는다. 옛 찾기는 붙은 글 그대로 찾는다.
      expect((await ids({ searchText: "육류 급식", searchWords: true })).sort()).toEqual([8001n, 8007n]);
      expect(await ids({ searchText: "육류 급식" })).toEqual([]);

      const withOpening = pageOf(await lists.listOpen({ ...listBase, includeOpensAt: true }));
      expect(withOpening.auctions.find((auction) => auction.auctionAttemptId === 8001n)?.opensAt?.toString()).toBe(OPENS_AT_8001);
      expect(withOpening.auctions.find((auction) => auction.auctionAttemptId === 8005n)?.opensAt).toBeNull();
      const plain = pageOf(await lists.listOpen(listBase));
      expect(plain.auctions.every((auction) => auction.opensAt === undefined)).toBe(true);
      expect(plain.auctions.every((auction) => auction.externalBidId === undefined)).toBe(true);

      // 원장 조인이 줄을 빼거나 늘리지 않고, 줄마다 자기 공고의 eaT id를 붙인다(#1446).
      const withNoticeId = pageOf(await lists.listOpen({ ...listBase, includeExternalBidId: true }));
      expect(withNoticeId.auctions.map((auction) => auction.auctionAttemptId)).toEqual(plain.auctions.map((auction) => auction.auctionAttemptId));
      expect(withNoticeId.auctions.map((auction) => auction.externalBidId))
        .toEqual(plain.auctions.map((auction) => `external-${auction.auctionAttemptId.toString(10)}`));

      // 이 표본의 build는 공고 글을 읽지 않았다. 배포한 뒤 새 build가 서기 전까지의 상태다(ADR 0138 결정 11).
      const unread = pageOf(await lists.listOpen({ ...listBase, withItemReadings: true }));
      expect(unread.auctions.length).toBeGreaterThan(0);
      expect(unread.auctions.every((auction) => auction.itemReading?.state === "not-read")).toBe(true);
      expect(unread.snapshotLineage?.itemWordsVersion).toBeNull();
    });
    await expectOwnedContainersCleanedUp();
  }, 240_000);

  test("읽어 낸 품목은 켠 요청에서만 거르기·칩 수·줄에 들고, 끄면 품목 칸이 빈 공고로 남는다(ADR 0138)", async () => {
    await itemReadingFacetsDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const lists = new DrizzleOpenAuctionReader(database);
      const summaries = new DrizzleOpenAuctionSummaryReader(database);
      const ids = async (narrowing: Narrowing) =>
        pageOf(await lists.listOpen({ ...listBase, ...narrowing })).auctions.map((auction) => auction.auctionAttemptId).toSorted();

      // 8004는 제목의 `축산물`에서 육류와 가금류를 읽었다. 가금류는 섞였을 수 있다는 뜻(`possible`)이지만 거르기에서는 남긴다(ADR 0138 결정 4).
      expect(await ids({ itemAtoms: ["가금류"] })).toEqual([8002n]);
      expect(await ids({ itemAtoms: ["가금류"], withItemReadings: true })).toEqual([8002n, 8004n]);
      // 품목 미상은 켠 요청에서 "eaT 품목도 읽어 낸 품목도 없는 공고"다.
      expect(await ids({ itemAtoms: ["농산물"], includeUnknownItem: true })).toEqual([8003n, 8004n, 8005n]);
      expect(await ids({ itemAtoms: ["농산물"], includeUnknownItem: true, withItemReadings: true })).toEqual([8003n, 8005n]);

      // 품목으로 걸러 빠진 공고 가운데 품목을 모르는 것의 수를 목록이 함께 말한다. 품목 거름과 `미상 포함`은 이 수를 바꾸지 않고 다른 거름은 바꾼다.
      const unobserved = async (narrowing: Narrowing) => pageOf(await lists.listOpen({ ...listBase, ...narrowing })).itemUnobservedCount;
      expect(await unobserved({ itemAtoms: ["농산물"], withItemReadings: true })).toBe(1);
      expect(await unobserved({ itemAtoms: ["농산물"], includeUnknownItem: true, withItemReadings: true })).toBe(1);
      expect(await unobserved({ withItemReadings: true })).toBe(1);
      expect(await unobserved({ itemAtoms: ["농산물"], withItemReadings: true, searchText: "없는 글자" })).toBe(0);
      expect(await unobserved({ itemAtoms: ["농산물"] })).toBeUndefined();

      const plain = await expectFacetsMatchList(lists, summaries, {}, [GIMHAE]);
      const read = await expectFacetsMatchList(lists, summaries, { withItemReadings: true }, [GIMHAE]);
      const countOf = (facets: OpenAuctionFacetsRecord, item: string) => facets.items.find((entry) => entry.item === item)?.count;
      expect([countOf(plain, "육류"), countOf(plain, "가금류"), plain.itemUnobserved]).toEqual([3, 1, 2]);
      expect([countOf(read, "육류"), countOf(read, "가금류"), read.itemUnobserved]).toEqual([4, 2, 1]);

      const asked = pageOf(await lists.listOpen({ ...listBase, withItemReadings: true }));
      const readingOf = (id: bigint) => asked.auctions.find((auction) => auction.auctionAttemptId === id)?.itemReading;
      // 품목은 넣은 순서가 아니라 어휘 순서로 온다.
      expect(readingOf(8004n)).toEqual({
        state: "read",
        source: "title",
        wordsVersion: "item-words-1",
        items: [{ item: "육류", certainty: "named", word: "축산물" }, { item: "가금류", certainty: "possible", word: "축산물" }],
      });
      expect(readingOf(8001n)).toEqual({ state: "none", wordsVersion: "item-words-1" });
      expect(readingOf(8005n)).toEqual({ state: "none", wordsVersion: "item-words-1" });
      expect(asked.snapshotLineage?.itemWordsVersion).toBe("item-words-1");
      const untouched = pageOf(await lists.listOpen(listBase));
      expect(untouched.auctions.every((auction) => auction.itemReading === undefined)).toBe(true);
      expect(untouched.snapshotLineage).not.toHaveProperty("itemWordsVersion");
    });
    await itemReadingFacetsDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
