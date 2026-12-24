// docker PostgreSQL이 필요한 통합 시험이다. 회차 요약을 build와 core 두 곳에서 읽어도(ADR 0140) 한 공고는 한 번만 나오고, core에서 읽은 줄이 다음 build가
// 만들 줄과 모든 열에서 같으며, 화면 칸마다 다른 SQL이 같은 시각에 같은 수를 내는지는 여기서만 확인할 수 있다. build는 dataplane 빌더의 SQL
// 사본으로 채운다.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import {
  AREA_ONLY_BUSINESS_NUMBER, buildRoundSummary, collect, COLLECTED_BUSINESS_NUMBER, ELIGIBILITY_AREA, finishPublication, GOVERNMENT_REGION_SCHEME, MY_PARTY, OTHER_ELIGIBILITY_AREA, OTHER_PARTY, PURCHASER, REGIONS, seedCollectedIdentities,
  type Collection, type RoundObservation,
} from "../../fixtures/collected-rounds.fixture";
import { connectTestSql, disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleReadinessReader } from "../modules/account/infrastructure/drizzle/drizzle-readiness-reader";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { DrizzleResultSeenCursorStore } from "../modules/account/infrastructure/drizzle/drizzle-result-seen-cursor-store";
import { ReadIntakeToday } from "../modules/operations/application/intake-today";
import { DrizzleIntakeStatusReader } from "../modules/operations/infrastructure/drizzle/drizzle-intake-status-reader";
import { DrizzleIntakeTodayReader, type IntakeTodayDatabase } from "../modules/operations/infrastructure/drizzle/drizzle-intake-today-reader";
import { ReadNationalFeed } from "../modules/operations/national-board/application/read-national-feed";
import { ReadNationalRegionCounts } from "../modules/operations/national-board/application/read-region-counts";
import { DrizzleNationalBoardReader } from "../modules/operations/national-board/infrastructure/drizzle/drizzle-national-board-reader";
import { GetMyHome } from "../modules/procurement/application/get-my-home";
import { GetMyResultPeriods } from "../modules/procurement/application/get-my-result-periods";
import { GetMyWinnerRanking } from "../modules/procurement/application/get-my-winner-ranking";
import { MyResultTallyReader } from "../modules/procurement/application/my-result-tallies";
import { DrizzleAreaAwardsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-area-awards-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { DrizzleMyHomeReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-home-reader";
import { DrizzleOrganizationDetailReader } from "../modules/procurement/infrastructure/drizzle/drizzle-organization-detail-reader";
import { DrizzleReplayValueReader } from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";
import { DrizzleResultPeriodReader } from "../modules/procurement/infrastructure/drizzle/drizzle-result-period-reader";
import { DrizzleSharedCustomerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-shared-customer-reader";
import { DrizzleSupplierPartyLabelReader } from "../modules/procurement/infrastructure/drizzle/drizzle-supplier-party-label-reader";
import { DrizzleValueCheckScoreReader } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import { GetOpeningDay } from "../modules/procurement/opening-day/application/get-opening-day";
import { ListOpeningDays } from "../modules/procurement/opening-day/application/list-opening-days";
import { DrizzleOpeningDayListReader } from "../modules/procurement/opening-day/infrastructure/drizzle/drizzle-opening-day-list-reader";
import { DrizzleOpeningDayReader } from "../modules/procurement/opening-day/infrastructure/drizzle/drizzle-opening-day-reader";
import { roundSummaryRelation } from "../platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../platform/database/round-summary/round-summary-source";
import { createUnitOfWork, type TransactionHandle } from "../platform/database/unit-of-work";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1344-round-summary",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

type Row = Readonly<Record<string, unknown>> & { readonly auction_attempt_id: string; readonly list_count: number | string | null; readonly result_visible_at: string | null };

const BOTH = [MY_PARTY, OTHER_PARTY];
/** 2026-12-14(월) 11시(KST) 개찰이다. */
const OPENED = "2026-12-14T02:00:00Z";
/** 다음 날 11시(KST) 개찰이다. */
const TOMORROW = "2026-12-15T02:00:00Z";
const before = (attempt: number, more: Partial<RoundObservation> = {}): RoundObservation =>
  ({ attempt, revision: attempt + 1000, status: "진행중", openedAt: OPENED, planned: null, roster: null, ...more });
const awarded = (attempt: number, step: number, party = MY_PARTY, more: Partial<RoundObservation> = {}): RoundObservation =>
  ({ attempt, revision: attempt + step * 1000, status: "낙찰", openedAt: OPENED, roster: BOTH, award: { party, rate: "90.123" }, ...more });

/**
 * 첫 build는 12:40(KST), 둘째 build는 20:40에 core를 읽었다. 그 뒤 결과가 21:30에, 새벽 대조가 다음 날 06:30에 들어왔고 다음 build는 07:40이다.
 * - 101 낮에 결과가 나와 둘째 build에 있다. 뒤에 다시 수집하지 않았다.
 * - 102 저녁에 낙찰. 낮의 개정본은 참가제한지역이 달랐다. 103 저녁에 유찰(빈 명단). 111 저녁에 취소.
 * - 104 낮에 결과가 나왔고 새벽 대조가 낙찰 업체와 낙찰률을 고쳤다.
 * - 105 저녁에 처음 본 공고(내일 개찰). 106 저녁에 처음 봤는데 이미 명단이 있는 공고(사흘 전 개찰).
 * - 107 재처리가 명단을 실었다. 다음 build까지 보이지 않는다.
 * - 108 저녁에 유찰, 109는 그 재공고(내일 개찰).
 * - 110 개찰이 공고보다 45일 넘게 뒤인 회차. 112 기초금액을 잃은 정정. 116 낙찰 결정이 없는 명단.
 * - 115 예정가격이 단가인 회차. 참가제한지역이 둘이다.
 * - 113 저녁에 결과가 나왔고, 새벽 대조가 더 이른 관측을 늦게 실었다. 최신은 관측 번호로 고르므로 결과가 남는다.
 * - 114 둘째 build가 읽기 5분 전에 끝난 발행이 실었다. 이미 build에 있다.
 */
const COLLECTIONS: Readonly<Record<"noon" | "afternoon" | "margin" | "evening" | "replay" | "dawn", Collection>> = {
  noon: {
    mode: "poll-open", endedAt: "2026-12-14T01:00:00Z", progressedAt: "2026-12-14T01:01:00Z",
    rounds: [
      ...[101, 103, 104, 107, 108, 111, 113, 114, 115, 116].map((attempt) => before(attempt)),
      before(102, { eligibilityAreas: [OTHER_ELIGIBILITY_AREA] }),
      before(110, { openedAt: "2026-12-14T02:00:00Z", announcedAt: "2026-10-01T00:00:00Z" }),
      before(112, { sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
    ],
  },
  afternoon: {
    mode: "poll-results", endedAt: "2026-12-14T05:00:00Z", progressedAt: "2026-12-14T05:01:02.345678Z",
    rounds: [awarded(101, 2), awarded(104, 2)],
  },
  margin: {
    mode: "poll-results", endedAt: "2026-12-14T11:34:00Z", progressedAt: "2026-12-14T11:35:00Z",
    rounds: [awarded(114, 2, OTHER_PARTY)],
  },
  evening: {
    mode: "poll-results", endedAt: "2026-12-14T12:30:00Z", progressedAt: "2026-12-14T12:31:02.345678Z",
    rounds: [
      awarded(102, 2),
      { ...before(103), revision: 2103, status: "유찰", roster: [] },
      before(105, { openedAt: TOMORROW, sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
      awarded(106, 1, OTHER_PARTY, { openedAt: "2026-12-11T02:00:00Z" }),
      { ...before(108), revision: 2108, status: "유찰", roster: [] },
      awarded(110, 2, MY_PARTY, { announcedAt: "2026-10-01T00:00:00Z" }),
      { ...before(111), revision: 2111, status: "공고취소" },
      { ...before(112), revision: 2112, base: null },
      awarded(113, 2, OTHER_PARTY, { observation: 5113, sido: REGIONS.sido.two, sigungu: REGIONS.sigungu.two }),
      awarded(115, 2, OTHER_PARTY, { planned: "1250.00", eligibilityAreas: [ELIGIBILITY_AREA, OTHER_ELIGIBILITY_AREA] }),
      { ...before(116), revision: 2116, status: "입찰마감", roster: BOTH, planned: "9950000.00" },
    ],
  },
  replay: { mode: "replay", endedAt: "2026-12-14T13:00:00Z", progressedAt: "2026-12-14T13:05:00Z", rounds: [awarded(107, 2)] },
  dawn: {
    mode: "daily-reconcile", endedAt: "2026-12-14T21:30:00Z", progressedAt: "2026-12-14T21:31:00Z",
    rounds: [
      awarded(104, 3, OTHER_PARTY, { award: { party: OTHER_PARTY, rate: "90.321" } }),
      { ...before(113), revision: 3113, observation: 4113 },
      before(109, { openedAt: TOMORROW, parent: 108 }),
    ],
  },
};
const EVENING_AT = "2026-12-14T12:31:02.345Z";

/** 배포 권한 파일이 준 권한만으로 합친 관계를 읽는다. 두 꼴(전체와 공고 하나씩)이 같은 줄을 내는지도 함께 본다. */
async function mergedRows(api: TestSql): Promise<ReadonlyMap<string, Row>> {
  const database = drizzle({ client: api });
  const relation = roundSummaryRelation(await readRoundSummarySource(database));
  const all = await database.execute<Row>(sql`select summary.* from ${relation.rows} summary order by summary.auction_attempt_id`);
  const one = await database.execute<Row>(sql`
    select summary.* from core.auction_attempt attempt cross join ${relation.at(sql`attempt.auction_attempt_id`)} summary order by summary.auction_attempt_id`);
  expect([...one]).toEqual([...all]);
  const byAttempt = new Map([...all].map((row) => [row.auction_attempt_id, row]));
  expect(byAttempt.size).toBe(all.length);
  return byAttempt;
}

const visibleAt = (row: Row | undefined): string | null | undefined =>
  row === undefined || row.result_visible_at === null ? row?.result_visible_at : Temporal.Instant.from(row.result_visible_at.replace(" ", "T").replace(/\+00$/, "Z")).toString();

const without = (rows: ReadonlyMap<string, Row>, ...attempts: readonly string[]) => [...rows.values()].filter((row) => !attempts.includes(row.auction_attempt_id));

async function seedThrough(owner: TestSql, regionScheme?: string): Promise<void> {
  await seedCollectedIdentities(owner);
  await collect(owner, COLLECTIONS.noon);
  await buildRoundSummary(owner, { readAt: "2026-12-14T03:40:00Z", activatedAt: "2026-12-14T03:54:00Z", ...(regionScheme === undefined ? {} : { regionScheme }) });
  await collect(owner, COLLECTIONS.afternoon);
  await collect(owner, COLLECTIONS.margin);
  await buildRoundSummary(owner, { readAt: "2026-12-14T11:40:00Z", activatedAt: "2026-12-14T11:54:00Z", ...(regionScheme === undefined ? {} : { regionScheme }) });
}

describe("회차 요약과 그 뒤 수집을 합친 읽기(PostgreSQL)", () => {
  test("build 뒤에 수집한 공고를 core에서 한 번만 읽고, 그 줄은 다음 build가 만들 줄과 모든 열에서 같다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner);
      const built = await mergedRows(api);
      expect([visibleAt(built.get("101")), visibleAt(built.get("114"))]).toEqual(["2026-12-14T05:01:02.345Z", "2026-12-14T11:35:00Z"]);
      expect([built.get("102")?.list_count, built.has("105")]).toEqual([null, false]);

      await collect(owner, COLLECTIONS.evening);
      await collect(owner, COLLECTIONS.replay);
      const evening = await mergedRows(api);
      const source = await readRoundSummarySource(drizzle({ client: api }));
      // 여유 시간 안의 발행(114)과 저녁 발행 둘이다. 재처리는 세지 않는다.
      expect([source?.publicationsAfterBuild, source?.resultsThrough?.toString()]).toEqual([2, EVENING_AT]);
      // 낙찰, 처음 본 공고의 명단, 예정가격이 단가인 회차, 낙찰 결정이 없는 명단이 모두 발행이 끝난 시각에 들어왔다.
      expect(["102", "106", "113", "115", "116"].map((attempt) => visibleAt(evening.get(attempt)))).toEqual(Array.from({ length: 5 }, () => EVENING_AT));
      expect([evening.get("102")?.winner_supplier_party_id, evening.get("102")?.awarded_bid_rate]).toEqual([MY_PARTY.toString(), "89.6724"]);
      expect([evening.get("115")?.awarded_bid_rate, evening.get("115")?.day_floor_bid_rate]).toEqual([null, null]);
      // 유찰과 취소는 명단이 없고 결과가 들어온 시각도 없다.
      expect(["103", "108", "111"].map((attempt) => visibleAt(evening.get(attempt)))).toEqual([null, null, null]);
      expect([evening.get("103")?.list_count, evening.get("106")?.list_count]).toEqual([null, 2]);
      expect(evening.get("110")?.quarantine_reason).toBe("opening-gap-over-45-days");
      // 기초금액을 잃은 정정은 빌더처럼 줄을 내지 않는다. 재처리가 실은 명단은 아직 build의 줄 그대로다.
      expect([evening.has("112"), evening.get("107")?.list_count]).toEqual([false, null]);

      await collect(owner, COLLECTIONS.dawn);
      const dawn = await mergedRows(api);
      // 정정은 새 낙찰 업체와 낙찰률을 내고, 결과가 처음 보인 시각은 그대로다.
      expect([dawn.get("104")?.winner_supplier_party_id, dawn.get("104")?.awarded_bid_rate, visibleAt(dawn.get("104"))])
        .toEqual([OTHER_PARTY.toString(), "89.8694", "2026-12-14T05:01:02.345Z"]);
      expect([visibleAt(dawn.get("113")), dawn.get("113")?.auction_revision_id]).toEqual([EVENING_AT, "2113"]);
      expect([dawn.has("109"), dawn.get("108")?.list_count]).toEqual([true, null]);

      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
      const rebuilt = await mergedRows(api);
      // 새 build가 모두 읽었으므로 함께 읽을 공고가 없다. 반영한 결과의 시각은 뒤로 가지 않는다.
      const settled = await readRoundSummarySource(drizzle({ client: api }));
      expect([settled?.collected, settled?.publicationsAfterBuild, settled?.resultsThrough?.toString()]).toEqual([null, 0, "2026-12-14T21:31:00Z"]);
      expect(without(rebuilt, "107")).toEqual(without(dawn, "107"));
      // 재처리가 실은 명단은 이 build가 처음 보여 준다.
      expect(visibleAt(rebuilt.get("107"))).toBe("2026-12-14T22:54:00Z");
    });
  }, 240_000);

  test("지역 체계를 번역한 build에서도 core에서 읽은 줄의 지역이 다음 build와 같고, 하나로 정해지지 않는 지역은 비운다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner, GOVERNMENT_REGION_SCHEME);
      await collect(owner, COLLECTIONS.evening);
      await collect(owner, COLLECTIONS.dawn);
      // 120은 원천이 이미 정부 코드로 준 공고다.
      await collect(owner, { mode: "poll-open", endedAt: "2026-12-14T21:40:00Z", progressedAt: "2026-12-14T21:41:00Z", rounds: [before(120, { sido: 92, sigungu: 91 })] });
      const merged = await mergedRows(api);
      const regionOf = (attempt: string) => [merged.get(attempt)?.region_sido_code_value_id, merged.get(attempt)?.region_sigungu_code_value_id];
      expect([regionOf("102"), regionOf("113"), regionOf("120")]).toEqual([["92", "91"], [null, null], ["92", "91"]]);
      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z", regionScheme: GOVERNMENT_REGION_SCHEME });
      expect([...(await mergedRows(api)).values()]).toEqual([...merged.values()]);
    });
  }, 240_000);

  test("반영이 끝나지 않은 발행은 보지 않고, 반영 도중에 읽은 build가 그 명단을 가졌으면 결과가 보인 시각을 바꾸지 않는다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner);
      const publication = await collect(owner, {
        mode: "poll-results", endedAt: "2026-12-14T22:38:00Z", progressedAt: "2026-12-14T22:39:00Z", state: "projecting", rounds: [awarded(102, 2), awarded(103, 2)],
      });
      expect((await mergedRows(api)).get("102")?.list_count).toBeNull();

      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
      expect(visibleAt((await mergedRows(api)).get("102"))).toBe("2026-12-14T22:39:00Z");
      await finishPublication(owner, publication, "2026-12-14T22:45:00Z");
      const finished = await mergedRows(api);
      expect((await readRoundSummarySource(drizzle({ client: api })))?.publicationsAfterBuild).toBe(1);
      expect([visibleAt(finished.get("102")), visibleAt(finished.get("103"))]).toEqual(["2026-12-14T22:39:00Z", "2026-12-14T22:39:00Z"]);
    });
  }, 240_000);

  test("마지막 묶음이 시각을 찍고 커밋하기 전에 읽은 build에서도 그 결과가 빠지지 않고 한 번만 나온다", async () => {
    await withDatabase(async ({ owner, api, ownerUrl }) => {
      await seedThrough(owner);
      const known = (await mergedRows(api)).size;
      // 묶음은 build가 읽기 1초 전에 끝난 시각을 찍었지만 build가 다 읽은 뒤에야 커밋한다. 시각만 보면 build에 든 것 같고 실제로는 없다.
      const stampedAt = "2026-12-14T22:39:59Z";
      const projector = connectTestSql(ownerUrl, { max: 1, connect_timeout: 5, onnotice: () => undefined });
      let publication = "";
      try {
        // 심는 자료에는 raw 관측이 없어 외래 키를 끈다. 연결마다 따로 끈다.
        await projector.unsafe("set session_replication_role = replica");
        await projector.begin(async (batch) => {
          publication = await collect(batch as unknown as TestSql, {
            mode: "poll-results", endedAt: "2026-12-14T22:38:00Z", progressedAt: stampedAt, state: "projecting", rounds: [awarded(102, 2), awarded(119, 1, OTHER_PARTY)],
          });
          const buildId = await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
          const stored = await owner<{ auction_attempt_id: string; list_count: number | null }[]>`
            select auction_attempt_id::text, list_count from mart.org_round_summary where build_id = ${buildId} and auction_attempt_id in (102, 119)`;
          expect([...stored]).toEqual([{ auction_attempt_id: "102", list_count: null }]);
        });
        await finishPublication(owner, publication, stampedAt);
      } finally {
        await projector.end({ timeout: 1 });
      }
      const source = await readRoundSummarySource(drizzle({ client: api }));
      expect([source?.publicationsAfterBuild, source?.resultsThrough?.toString()]).toEqual([1, stampedAt]);
      const merged = await mergedRows(api);
      expect(merged.size).toBe(known + 1);
      expect(["102", "119"].map((attempt) => [merged.get(attempt)?.list_count, visibleAt(merged.get(attempt))])).toEqual([[2, stampedAt], [2, stampedAt]]);
      await buildRoundSummary(owner, { readAt: "2026-12-15T03:40:00Z", activatedAt: "2026-12-15T03:54:00Z" });
      expect([...(await mergedRows(api)).values()]).toEqual([...merged.values()]);
    });
  }, 240_000);

  test("발행이 겹쳐 나중에 시작한 쪽이 먼저 끝나도 반영한 시각은 늦게 끝난 쪽이고, 공고마다 결과를 처음 실은 발행의 시각이 다음 build에서도 같다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner);
      await collect(owner, COLLECTIONS.replay);
      // 새 공고 수집이 먼저 시작해 20분 뒤에 끝났고, 그 사이에 결과 수집이 시작해 1분 만에 끝났다. 117은 처음 봤는데 이미 결과가 있고 낙찰률이 비상식적으로 크다.
      await collect(owner, {
        mode: "poll-open", endedAt: "2026-12-14T13:30:00Z", progressedAt: "2026-12-14T13:50:00Z",
        rounds: [before(118), awarded(102, 2), awarded(117, 1, OTHER_PARTY, { award: { party: OTHER_PARTY, rate: "100000000000.000" } })],
      });
      await collect(owner, { mode: "poll-results", endedAt: "2026-12-14T13:35:00Z", progressedAt: "2026-12-14T13:36:00Z", rounds: [awarded(102, 3), awarded(107, 3)] });
      const database = drizzle({ client: api });
      const through = async () => {
        const source = await readRoundSummarySource(database);
        const status = await new DrizzleIntakeStatusReader(database as never).read(Temporal.Instant.from("2026-12-14T14:30:00Z"));
        expect(status.visible.resultsThrough?.toString()).toBe(source?.resultsThrough?.toString());
        return source?.resultsThrough?.toString();
      };
      expect(await through()).toBe("2026-12-14T13:50:00Z");
      const overlapped = await mergedRows(api);
      // 107은 재처리가 먼저 실었지만 정기 수집이 실은 때부터 화면에 나왔다. 118은 아직 결과가 없다.
      expect(["102", "107", "117", "118"].map((attempt) => visibleAt(overlapped.get(attempt))))
        .toEqual(["2026-12-14T13:36:00Z", "2026-12-14T13:36:00Z", "2026-12-14T13:50:00Z", null]);
      expect([overlapped.get("117")?.winner_supplier_party_id, overlapped.get("117")?.awarded_bid_rate]).toEqual([OTHER_PARTY.toString(), null]);

      await collect(owner, { mode: "poll-results", endedAt: "2026-12-14T14:10:00Z", progressedAt: "2026-12-14T14:11:00Z", rounds: [awarded(118, 2)] });
      expect(await through()).toBe("2026-12-14T14:11:00Z");
      const merged = await mergedRows(api);
      expect(visibleAt(merged.get("118"))).toBe("2026-12-14T14:11:00Z");
      await buildRoundSummary(owner, { readAt: "2026-12-14T22:40:00Z", activatedAt: "2026-12-14T22:54:00Z" });
      expect([...(await mergedRows(api)).values()]).toEqual([...merged.values()]);
    });
  }, 240_000);

  test("저녁에 나온 결과를 다음 build 전에도 전국 건수, 새 소식, 오늘 결과, 개찰 하루, 홈, 결과 기간, 낙찰 순위, 학교 상세, 내 지역 낙찰, 운영자 업체 화면이 같은 수로 낸다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedThrough(owner);
      const screen = await registeredScreen(owner, api, "2026-12-14T13:30:00Z");

      // 20:40 build만 읽을 때다. 오늘 결과는 101·104·114 셋이고 내 업체의 낙찰은 101·104다. 참가제한지역은 102만 다르다.
      expect(await screen()).toEqual({
        results: { counts: 3, feed: 3, feedDay: "2026-12-14", today: 3 }, opened: 3, opening: { counts: 12, dayList: 12, day: 12 },
        won: { home: 2, period: 2, ranking: 2 }, school: { head: 12, past: 12, area: 11 }, firm: { ledger: 3, shared: 3 },
        area: { decided: 3, otherOnly: 0, business: 11, sharedWithFirm: 3, sharedList: 3 },
        resultsThrough: "2026-12-14T11:35:00Z", nextOpening: null,
      });

      await collect(owner, COLLECTIONS.evening);
      // 오늘 결과에 102·106·113·115·116이 더해진다. 격리된 110은 세지 않는다. 결과가 나온 오늘 개찰에는 유찰된 103·108이 들고 사흘 전에 개찰한 106은 들지
      // 않는다. 취소된 111과 기초금액을 잃은 112는 오늘 개찰에서 빠진다. 학교와 업체의 장부는 취소된 회차도 지난 공고로 세어 112만 빠진다.
      // 내 낙찰에는 102와 116이 더해진다. 116은 낙찰 결정이 없지만 하한 위 최저를 내 업체가 냈다.
      // 102는 결과 개정본의 참가제한지역이 내 지역이라 지역으로 세는 칸에 새로 든다. 두 지역을 함께 물어도 지역이 둘인 115는 한 번만 센다. 다른 지역만 물으면
      // 115 하나다. 앞 개정본만 그 지역이던 102는 들지 않는다.
      expect(await screen()).toEqual({
        results: { counts: 8, feed: 8, feedDay: "2026-12-14", today: 8 }, opened: 9, opening: { counts: 10, dayList: 10, day: 10 },
        won: { home: 4, period: 4, ranking: 4 }, school: { head: 11, past: 11, area: 11 }, firm: { ledger: 7, shared: 7 },
        area: { decided: 9, otherOnly: 1, business: 11, sharedWithFirm: 7, sharedList: 7 },
        resultsThrough: EVENING_AT, nextOpening: null,
      });
    });
  }, 240_000);

  test("사흘 멈췄다가 켜진 뒤 새벽 대조가 지난 개찰의 결과를 한꺼번에 실으면, 사흘 된 build에서도 화면마다 같은 수를 내고 다음 build 뒤에도 바뀌지 않는다", async () => {
    await withDatabase(async ({ owner, api }) => {
      // 14일 20:40에 읽은 build를 끝으로 수집과 build가 모두 멈췄고 17일 15:20에 켜졌다. 지금은 18일 08:00(KST)이고 07:40 build가 아직 없다.
      await seedThrough(owner);
      const screen = await registeredScreen(owner, api, "2026-12-17T23:00:00Z");
      await collect(owner, {
        mode: "poll-results", endedAt: "2026-12-17T06:20:00Z", progressedAt: "2026-12-17T06:21:00Z", rounds: [before(133, { openedAt: "2026-12-18T02:00:00Z" })],
      });
      // 결과 회차는 입찰 기간에 오늘이 든 공고만 본다. 대조 전에는 멈춘 동안 개찰한 결과가 비어 있는데도 반영한 시각은 켜진 날로 옮겨진다.
      // 오늘 결과는 0건이고, 새 소식은 마지막으로 결과가 들어온 14일의 목록을 그 날짜와 함께 낸다.
      expect(await screen()).toMatchObject({
        results: { counts: 0, feed: 3, feedDay: "2026-12-14", today: 0 }, won: { home: 2, period: 2, ranking: 2 }, resultsThrough: "2026-12-17T06:21:00Z",
      });

      await collect(owner, {
        mode: "daily-reconcile", endedAt: "2026-12-17T22:10:00Z", progressedAt: "2026-12-17T22:20:00Z",
        rounds: [
          awarded(102, 2),
          { ...before(103), revision: 2103, status: "유찰", roster: [] },
          awarded(104, 3),
          awarded(130, 1, MY_PARTY, { openedAt: TOMORROW }),
          awarded(131, 1, OTHER_PARTY, { openedAt: "2026-12-16T02:00:00Z" }),
          awarded(132, 1, MY_PARTY, { openedAt: "2026-12-17T02:00:00Z" }),
        ],
      });
      const collected = await screen();
      // 오늘 들어온 결과는 지난 개찰의 102·130·131·132다. 전에 본 104는 다시 새 결과가 되지 않고, 오늘 개찰한 결과는 아직 없다.
      expect(collected).toEqual({
        results: { counts: 4, feed: 4, feedDay: "2026-12-18", today: 4 }, opened: 0, opening: { counts: 1, dayList: 12, day: 12 },
        won: { home: 5, period: 5, ranking: 5 }, school: { head: 15, past: 15, area: 15 }, firm: { ledger: 7, shared: 7 },
        area: { decided: 8, otherOnly: 0, business: 15, sharedWithFirm: 7, sharedList: 7 },
        resultsThrough: "2026-12-17T22:20:00Z", nextOpening: null,
      });
      const merged = await mergedRows(api);
      await buildRoundSummary(owner, { readAt: "2026-12-17T22:40:00Z", activatedAt: "2026-12-17T22:54:00Z" });
      expect(await screen()).toEqual(collected);
      expect([...(await mergedRows(api)).values()]).toEqual([...merged.values()]);
    });
  }, 240_000);

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});

/** 내 사업장과, 넣을 지역만 정한 다른 고객의 사업장을 등록하고 `now`에 두 고객이 보는 화면을 읽는 함수를 돌려준다. */
async function registeredScreen(owner: TestSql, api: TestSql, now: string) {
  const database = drizzle({ client: api });
  const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
  const { workspace, principalId } = await account.initializeAccount({ subject: "rounds-1344", workspaceName: "회차 요약 시험" });
  const mine = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: COLLECTED_BUSINESS_NUMBER });
  if (mine.kind !== "registered") throw new Error("시험 사업장 등록이 실패했다");
  // 다른 고객의 투찰 없는 사업장이다. 넣을 지역으로 공고를 센다.
  const other = await account.initializeAccount({ subject: "rounds-1344-area", workspaceName: "넣을 지역 시험" });
  const area = await account.registerBusiness({
    workspaceId: other.workspace.workspaceId, principalId: other.principalId, businessNumber: AREA_ONLY_BUSINESS_NUMBER,
  });
  if (area.kind !== "registered") throw new Error("넣을 지역 사업장 등록이 실패했다");
  await owner`insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
    select registered_business_id, ${ELIGIBILITY_AREA}, ${other.principalId.toString()}::bigint from app.registered_business
     where business_number = ${AREA_ONLY_BUSINESS_NUMBER}`;
  return screenOf(api, now, { workspaceId: workspace.workspaceId, principalId }, other.workspace.workspaceId);
}

/** 같은 시각의 화면 숫자를 칸마다 자기 조회로 읽는다. `areaWorkspaceId`는 넣을 지역만 정한 다른 고객이다. */
function screenOf(api: TestSql, now: string, mine: { readonly workspaceId: bigint; readonly principalId: bigint }, areaWorkspaceId: bigint) {
  const database = drizzle({ client: api });
  const accountDatabase = database as unknown as AccountDatabase;
  const intakeDatabase = database as unknown as IntakeTodayDatabase;
  const clock = fixedClock(Temporal.Instant.from(now));
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  const businesses = new DrizzleRegisteredBusinessReader();
  const ledger = new DrizzleAuctionLedgerReader();
  const ledgerRows = new DrizzleMyAuctionLedgerReader(database);
  const replay = new DrizzleReplayValueReader(database, new DrizzleValueCheckScoreReader(database));
  const tallies = new MyResultTallyReader(businesses, ledger, ledgerRows, new DrizzleResultPeriodReader(), replay);
  const board = new DrizzleNationalBoardReader(intakeDatabase);
  const organizations = new DrizzleOrganizationDetailReader(database);
  const sharedCustomers = new DrizzleSharedCustomerReader(accountDatabase);
  const today = { openedFrom: Temporal.Instant.from("2026-12-13T15:00:00Z"), openedBefore: clock.now() };
  const organizationId = BigInt(PURCHASER);
  const everything = { kind: "results", sidoId: null, sigunguIds: null } as const;
  return async () => {
    const regions = await Effect.runPromise(new ReadNationalRegionCounts(board, clock).execute());
    const feed = await Effect.runPromise(new ReadNationalFeed(board, clock, { instants: 30, rowsPerGroup: 30, groupRows: 30 })
      .execute({ filter: everything, pick: { kind: "page", before: null } }));
    const todayResults = await Effect.runPromise(new ReadIntakeToday(new DrizzleIntakeTodayReader(intakeDatabase), clock, { pageSize: 30, perRun: 30 })
      .execute({ kind: "results", sidoId: null, eligibilityAreaIds: null, runId: null, cursor: null }));
    const day = await Effect.runPromise(new GetOpeningDay(snapshot, new DrizzleOpeningDayReader(), clock).execute({ day: "2026-12-14", sidoCodeValueId: null }));
    const days = await Effect.runPromise(new ListOpeningDays(snapshot, new DrizzleOpeningDayListReader(), clock).execute());
    const home = await Effect.runPromise(new GetMyHome(snapshot, tallies, businesses, ledger, new DrizzleMyHomeReader(), ledgerRows, replay,
      new DrizzleResultSeenCursorStore(accountDatabase), new DrizzleReadinessReader(accountDatabase), clock).execute({ ...mine, businessIds: null }));
    const periods = await Effect.runPromise(new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock)
      .execute({ workspaceId: mine.workspaceId, businessIds: null, daysOfMonth: null }));
    const ranking = await Effect.runPromise(new GetMyWinnerRanking(snapshot, tallies, businesses, ledgerRows, new DrizzleSupplierPartyLabelReader(), clock)
      .execute({ workspaceId: mine.workspaceId, businessIds: null, range: { fromMonth: null, throughMonth: null }, includeCumulative: false, winnerId: null }));
    const school = await organizations.readProfile({ organizationId, range: today });
    const areaRoundsOf = async (handle: TransactionHandle, ...areas: readonly number[]) => await new DrizzleAreaAwardsReader()
      .findRounds(handle, { ...today, areaIds: areas.map(BigInt), supplierPartyIds: [], registeredBusinessIds: [] });
    const [past, firmLedger, areaRounds, otherAreaRounds] = await snapshot.run(async (handle) => [
      await ledger.findByOrganization(handle, { ...today, organizationId, supplierPartyIds: [MY_PARTY_ID], withWinner: false }),
      await ledger.findBySupplier(handle, { ...today, supplierPartyId: MY_PARTY_ID }),
      await areaRoundsOf(handle, ELIGIBILITY_AREA, OTHER_ELIGIBILITY_AREA),
      await areaRoundsOf(handle, OTHER_ELIGIBILITY_AREA),
    ] as const);
    const shared = await sharedCustomers.compareFirm({ supplierPartyId: MY_PARTY_ID, counterpartWorkspaceIds: [areaWorkspaceId], window: today });
    const sharedList = await sharedCustomers.firmAttempts({ supplierPartyId: MY_PARTY_ID, counterpartWorkspaceId: areaWorkspaceId, window: today, limit: 50 });
    const status = await new DrizzleIntakeStatusReader(database as never).read(clock.now());
    return {
      results: { counts: regions.totals.results, feed: feed.total, feedDay: feed.listedDay as string, today: todayResults.overview.sampleCount },
      opened: regions.totals.opened,
      opening: { counts: regions.totals.openings, dayList: days.days.find((entry) => entry.day === "2026-12-14")?.total, day: day.auctions.length },
      won: {
        home: home.thisMonth?.figures.won, period: periods.months.find((row) => row.month === "2026-12")?.figures.won,
        ranking: ranking.top.find((rank) => rank.supplierPartyId === MY_PARTY_ID)?.auctionCount,
      },
      school: { head: school?.summary.auctionCount, past: past.length, area: school?.areas[0]?.auctionCount },
      firm: { ledger: firmLedger.length, shared: shared?.attemptCount },
      // 결과가 나온 지역 공고, 넣을 지역만 정한 사업장의 공고, 그 가운데 내 업체도 넣은 공고(수와 목록)다.
      area: { decided: areaRounds.length, otherOnly: otherAreaRounds.length, business: shared?.businesses[0]?.attemptCount, sharedWithFirm: shared?.pairs[0]?.sharedCount, sharedList: sharedList.total },
      resultsThrough: status.visible.resultsThrough?.toString() ?? null,
      nextOpening: regions.nextOpening,
    };
  };
}

const MY_PARTY_ID = BigInt(MY_PARTY);
