// docker PostgreSQL이 필요한 통합 시험이다. 단추(전국)·지도(시도)·타일(시군구)·목록 묶음의 수가 서로 다른 SQL에서 나오므로, 같은 자료에서 서로
// 맞는지를 여기서만 확인할 수 있다(#1182). 자료와 손으로 센 값은 `national-board.fixture.ts`가 적는다.
import { describe, expect, test } from "bun:test";
import { intakeFeedV1ResponseSchema, intakeRegionsV1ResponseSchema, type IntakeFeedV1Response, type IntakeRegionCounts } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { disposableDatabase, type TestSql } from "../../../../../fixtures/disposable-database.fixture";
import type { FeedFilter } from "../application/national-board-reader";
import { ReadNationalFeed, type NationalFeedPick } from "../application/read-national-feed";
import { ReadNationalRegionCounts } from "../application/read-region-counts";
import { DrizzleNationalBoardReader } from "../infrastructure/drizzle/drizzle-national-board-reader";
import type { IntakeTodayDatabase } from "../../infrastructure/drizzle/drizzle-intake-today-reader";
import { toIntakeFeedResponse, toIntakeRegionsResponse } from "../presentation/http/national-board.presenter";
import { activateBuild, ARRIVED, AS_OF, REGION, seedNationalBoard } from "./national-board.fixture";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1182-national-board",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

const PAGING = { instants: 2, rowsPerGroup: 2, groupRows: 3 };
const EVERYTHING: FeedFilter = { kind: null, sidoId: null, sigunguIds: null };
const FIRST_PAGE: NationalFeedPick = { kind: "page", before: null };

const counts = (notices: number, results: number, openings: number, opened: number): IntakeRegionCounts => ({ notices, results, openings, opened });
const NOTHING = counts(0, 0, 0, 0);

/** 배포 권한 파일이 준 권한만으로 읽는다 — api 역할 연결이다. 응답은 늘 공개 계약을 거쳐 화면이 보는 꼴로 견준다. */
function boardOf(api: TestSql, now = AS_OF) {
  const reader = new DrizzleNationalBoardReader(drizzle({ client: api }) as unknown as IntakeTodayDatabase);
  const clock = fixedClock(Temporal.Instant.from(now));
  return {
    regions: async () => intakeRegionsV1ResponseSchema.parse(toIntakeRegionsResponse(await Effect.runPromise(new ReadNationalRegionCounts(reader, clock).execute()))),
    feed: async (filter: Partial<FeedFilter> = {}, pick = FIRST_PAGE, paging = PAGING) =>
      intakeFeedV1ResponseSchema.parse(toIntakeFeedResponse(await Effect.runPromise(
        new ReadNationalFeed(reader, clock, paging).execute({ filter: { ...EVERYTHING, ...filter }, pick }),
      ))),
  };
}

const groupsOf = (feed: IntakeFeedV1Response) =>
  feed.groups.map((group) => [group.kind, group.arrivedAt, group.count, group.rows.map((row) => Number(row.auctionAttemptId))]);

describe("전국 현황판(PostgreSQL)", () => {
  test("build 전에는 활성 지역이 모두 0건이고, 새 공고 build만 있으면 결과와 개찰은 0건이며 계보가 그 까닭을 말한다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const builds = await seedNationalBoard(owner);
      const board = boardOf(api);

      const before = await board.regions();
      expect(before.totals).toEqual(NOTHING);
      expect(before.sidos.map((entry) => [entry.sido.label, entry.sigungus.map(({ sigungu }) => sigungu.label)])).toEqual([["경남", ["김해시", "창원시"]], ["부산", ["부산진구"]]]);
      expect([before.meta.lineage.notices.buildId, before.meta.lineage.results.buildId, before.nextOpening]).toEqual([null, null, null]);
      expect(await board.feed()).toMatchObject({ groups: [], total: 0, before: null });

      await activateBuild(owner, builds.notices);
      const noticesOnly = await board.regions();
      expect(noticesOnly.totals).toEqual(counts(8, 0, 0, 0));
      expect([noticesOnly.meta.lineage.notices.buildId, noticesOnly.meta.lineage.results.buildId]).toEqual([builds.notices, null]);
      expect((await board.feed()).groups.map((group) => group.kind)).toEqual(["notices", "notices"]);
      expect((await board.feed({ kind: "results" })).total).toBe(0);
    });
  });

  test("전국 수는 시도 합에 지역 미표시를 더한 수이고, 어느 지역을 골라도 목록 묶음의 합이 지도와 타일의 수와 같다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const builds = await seedNationalBoard(owner);
      await activateBuild(owner, builds.notices);
      await activateBuild(owner, builds.results);
      const board = boardOf(api);
      const regions = await board.regions();

      expect(regions.totals).toEqual(counts(8, 2, 4, 3));
      expect(regions.unknownRegion).toEqual(counts(1, 0, 0, 0));
      const [gyeongnam, busan] = regions.sidos;
      expect([gyeongnam?.shapeKeys, gyeongnam?.counts, gyeongnam?.unknownSigungu]).toEqual([["south-gyeongsang"], counts(5, 1, 3, 2), counts(1, 0, 0, 0)]);
      expect(gyeongnam?.sigungus.map(({ sigungu, counts: value }) => [sigungu.label, value])).toEqual([["김해시", counts(3, 1, 1, 1)], ["창원시", counts(1, 0, 2, 1)]]);
      // 708은 시도가 부산이고 시군구가 창원이다. 부산에는 들어가고 창원 타일에는 들어가지 않는다.
      expect([busan?.counts, busan?.unknownSigungu]).toEqual([counts(2, 1, 1, 1), counts(1, 0, 0, 0)]);
      expect(busan?.sigungus.map(({ sigungu, counts: value }) => [sigungu.label, value])).toEqual([["부산진구", counts(1, 1, 1, 1)]]);
      expect(regions.nextOpening).toBeNull();

      // 단추·지도·타일의 수마다 같은 거름의 목록을 끝까지 읽어 견준다.
      const totalOf = async (filter: Partial<FeedFilter>) => {
        const feed = await board.feed(filter, FIRST_PAGE, { ...PAGING, instants: 30 });
        expect(feed.groups.reduce((sum, group) => sum + group.count, 0)).toBe(feed.total);
        return feed.total;
      };
      const places: readonly (readonly [Partial<FeedFilter>, IntakeRegionCounts])[] = [
        [{}, regions.totals],
        ...regions.sidos.flatMap((entry) => {
          const sidoId = BigInt(entry.sido.codeValueId);
          return [
            [{ sidoId }, entry.counts] as const,
            ...entry.sigungus.map(({ sigungu, counts: value }) => [{ sidoId, sigunguIds: [BigInt(sigungu.codeValueId)] }, value] as const),
          ];
        }),
      ];
      for (const [place, value] of places) {
        expect([await totalOf(place), await totalOf({ ...place, kind: "notices" }), await totalOf({ ...place, kind: "results" })])
          .toEqual([value.notices + value.results, value.notices, value.results]);
      }
      // 시군구를 여러 곳 고르면 합집합이다.
      expect(await totalOf({ sidoId: BigInt(REGION.gyeongnam), sigunguIds: [BigInt(REGION.gimhae), BigInt(REGION.changwon)] })).toBe(5);
    });
  });

  test("목록은 늦게 들어온 묶음부터 새 공고와 결과를 섞고, 쪽과 묶음을 이어 읽어도 빠지거나 겹치는 줄이 없다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const builds = await seedNationalBoard(owner);
      await activateBuild(owner, builds.notices);
      await activateBuild(owner, builds.results);
      const { feed } = boardOf(api);

      const first = await feed();
      expect(groupsOf(first)).toEqual([
        ["results", ARRIVED.last, 1, [722]],
        ["notices", ARRIVED.both, 6, [706, 705]],
        ["results", ARRIVED.both, 1, [721]],
      ]);
      expect([first.total, first.before]).toEqual([10, ARRIVED.both]);
      const second = await feed({}, { kind: "page", before: Temporal.Instant.from(first.before ?? "") });
      expect(groupsOf(second)).toEqual([["notices", ARRIVED.first, 2, [708, 707]]]);
      expect([second.total, second.before]).toEqual([10, null]);

      // 화면에 실린 시각 글자를 그대로 돌려보내 묶음 하나를 마저 읽는다. 마이크로초가 잘리면 묶음을 찾지 못한다.
      const group = (after: bigint, filter: Partial<FeedFilter> = {}, arrivedAt: string = ARRIVED.both) =>
        feed({ kind: "notices", ...filter }, { kind: "group", group: { kind: "notices", arrivedAt: Temporal.Instant.from(arrivedAt), after } });
      expect(groupsOf(await group(705n))).toEqual([["notices", ARRIVED.both, 6, [704, 703, 702]]]);
      expect(groupsOf(await group(702n))).toEqual([["notices", ARRIVED.both, 6, [701]]]);
      expect(groupsOf(await group(703n, { sidoId: BigInt(REGION.gyeongnam) }))).toEqual([["notices", ARRIVED.both, 4, [702, 701]]]);
      // 그 사이 사라진 묶음은 빈 목록이다.
      expect(await group(705n, {}, "2026-12-14T00:00:00Z")).toMatchObject({ groups: [], total: 8 });

      const [result] = (await feed({ kind: "results" })).groups;
      expect(result?.rows[0]).toMatchObject({
        organization: { organizationId: "41" },
        title: "급식 식재료 구매 722",
        region: { sido: { label: "부산", scheme: "eat:auction-location-sido" }, sigungu: { label: "부산진구", scheme: "eat:auction-location-sigungu" } },
        itemLabel: "가금류",
        openedAt: "2026-12-13T05:00:00Z",
        winner: { supplierPartyId: "77" },
        listCount: 39,
      });
      // 두 번 관측한 701은 가장 나중 관측의 지역이다.
      const gimhae = await feed({ sidoId: BigInt(REGION.gyeongnam), sigunguIds: [BigInt(REGION.gimhae)], kind: "notices" });
      expect(groupsOf(gimhae)).toEqual([["notices", ARRIVED.both, 2, [702, 701]], ["notices", ARRIVED.first, 1, [707]]]);
    });
  });

  test("오늘 들어온 소식이 없는 날에는 7일 안에서 가장 최근에 들어온 날의 목록을 끝까지 읽고, 지역 건수는 오늘 것 그대로 0건이다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const builds = await seedNationalBoard(owner);
      await activateBuild(owner, builds.notices);
      await activateBuild(owner, builds.results);

      // 마지막 소식은 12-14에 들어왔다. 이틀 뒤에 열어도 12-14의 목록이고, 이어 읽는 쪽과 묶음도 그 날이다.
      const wednesday = boardOf(api, "2026-12-16T01:00:00Z");
      expect((await wednesday.regions()).totals).toEqual(NOTHING);
      const first = await wednesday.feed();
      expect([first.meta.day, first.listedDay, first.total, first.groups.length]).toEqual(["2026-12-16", "2026-12-14", 10, 3]);
      const second = await wednesday.feed({}, { kind: "page", before: Temporal.Instant.from(first.before ?? "") });
      expect([second.listedDay, groupsOf(second), second.before]).toEqual(["2026-12-14", [["notices", ARRIVED.first, 2, [708, 707]]], null]);
      const rest = await wednesday.feed({ kind: "notices" }, { kind: "group", group: { kind: "notices", arrivedAt: Temporal.Instant.from(ARRIVED.both), after: 705n } });
      expect([rest.listedDay, groupsOf(rest)]).toEqual(["2026-12-14", [["notices", ARRIVED.both, 6, [704, 703, 702]]]]);
      // 날은 전국으로 정한다. 그 날 고른 지역에 결과가 없으면 더 앞의 날로 가지 않고 빈 목록이다.
      const changwon = await wednesday.feed({ kind: "results", sidoId: BigInt(REGION.gyeongnam), sigunguIds: [BigInt(REGION.changwon)] });
      expect([changwon.listedDay, changwon.total]).toEqual(["2026-12-14", 0]);

      expect((await boardOf(api, "2026-12-21T01:00:00Z").feed()).listedDay).toBe("2026-12-14");
      expect(await boardOf(api, "2026-12-22T01:00:00Z").feed()).toMatchObject({ listedDay: "2026-12-22", groups: [], total: 0 });
      // 하루의 첫 소식이 들어오기 전인 자정에도 어제의 목록이다.
      expect((await boardOf(api, "2026-12-14T15:00:00Z").feed()).listedDay).toBe("2026-12-14");
    });
  });

  test("오늘 개찰이 없는 날에는 14일 안의 다음 개찰일과 그날 공고 수를 내고, 취소 공고만 있는 날은 건너뛴다", async () => {
    await withDatabase(async ({ owner, api }) => {
      const builds = await seedNationalBoard(owner);
      await activateBuild(owner, builds.results);

      // 활성 build의 행은 바꿀 수 없어 시계로 옮긴다. 12-12에 열면 다음 개찰은 12-13의 722 하나다.
      const saturday = boardOf(api, "2026-12-12T01:00:00Z");
      expect((await saturday.regions()).nextOpening).toEqual({ day: "2026-12-13", openings: 1 });
      expect((await boardOf(api, "2026-11-20T01:00:00Z").regions()).nextOpening).toBeNull();
      await owner`update core.auction_revision set source_status = '공고취소' where auction_revision_id = 9822`;
      expect((await saturday.regions()).nextOpening).toEqual({ day: "2026-12-14", openings: 4 });
    });
  });

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});
