// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts` 위에 참가제한지역 코드·칸 배치·지역 회차 mart build 하나를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 30일 경계(KST 자정), 낙찰 공고만 세는지, 시도 칸이 시도 안 여러 코드에 열린 공고를 한 번만 세는지,
// 칸 배치가 `core.code_value_tile`에서 오는지, 배치 없는 코드가 칸 밖에 남는지(#1148).
import { describe, expect, test } from "bun:test";
import { areaTileMapV1ResponseSchema } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { AreaTileMap } from "../modules/procurement/application/area-tile-map";
import { DrizzleAreaTileMapReader } from "../modules/procurement/infrastructure/drizzle/drizzle-area-tile-map-reader";
import { toAreaTileMapResponse } from "../modules/procurement/presentation/http/area-tile-map.presenter";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { seedOwnBid } from "../../fixtures/own-bid.fixture";

const SIDO = 11480n;
const BIG = 11481n;
const QUIET = 11482n;
const LOOSE = 11483n;
const OLD_SIDO = 11484n;
const OTHER_SCHEME = 11485n;
const BUILD = 1148n;

/**
 * 지역 회차 mart build 하나다. 기준 시각 2026-12-14 12:00 KST라 기간은 2026-11-15~2026-12-14다(KST 자정 경계).
 * - BIG(김해시): 기간 안 낙찰 50건(하한선 위 0.1000·0.2001 반반 → 0.1501, 참여 4·5 반반 → 4.5). 그중 10건은 SIDO(경남/전체)에도 함께
 *   열렸다. 기간 첫 순간(11-15 00:00 KST) 낙찰 1건은 들고 직전(11-14 23:59:59 KST) 1건은 빠진다 — 둘 다 숫자 열이 비어 표본은 그대로다.
 *   기간 안 유찰 5건은 세지 않는다.
 * - QUIET(창원시): 칸만 있고 공고가 없다.
 * - LOOSE(15999): 칸 배치가 없는 코드에 낙찰 2건(하한선 위 0.5000, 참여 7) → 칸 밖.
 * - OLD_SIDO(05000 광주/전체): 칸 배치가 없는 옛 시도 전체 코드에 낙찰 1건 → 칸 밖.
 * - 다른 체계(공고지역 시도)의 같은 글자 코드 `15653`에 칸 줄이 있어도 참가제한지역 지도에 들지 않는다.
 */
const tileSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (11470, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (11471, 'eat:auction-location-sido', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${SIDO}, 11470, '15000'), (${BIG}, 11470, '15653'), (${QUIET}, 11470, '15714'),
    (${LOOSE}, 11470, '15999'), (${OLD_SIDO}, 11470, '05000'), (${OTHER_SCHEME}, 11471, '15653');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
  values (${SIDO}, '경남/전체', 'ko', '2026-12-01T00:00:00Z', 6101), (${BIG}, '경남/김해시', 'ko', '2026-12-01T00:00:00Z', 6101);
  insert into core.code_value_tile (layout, code_value_id, tile_row, tile_column)
  values ('eligibility-sido', ${SIDO}, 3, 3), ('eligibility-sigungu:15000', ${BIG}, 1, 5),
    ('eligibility-sigungu:15000', ${QUIET}, 1, 4), ('eligibility-sigungu:15000', ${OTHER_SCHEME}, 0, 0);
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000001148', 'eat-1148', 'release-1148', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (${BUILD}, 'eligibility_round', '00000000-0000-4000-9000-000000001148', 'mart-r13', '${"a".repeat(40)}',
    'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, above_floor_pp, participant_count,
     joint_area, whole_sido)
  select ${BUILD}, 30000 + n, area.id, timestamptz '2026-11-20T02:00:00Z' + (n || ' hours')::interval, 100, 'awarded',
         case when n % 2 = 0 then 0.1000 else 0.2001 end, case when n % 2 = 0 then 4 else 5 end, n <= 10, area.id = ${SIDO}
    from generate_series(1, 50) as n
    cross join (values (${BIG}), (${SIDO})) as area(id)
   where area.id = ${BIG} or n <= 10;
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, above_floor_pp, participant_count,
     joint_area, whole_sido)
  values (${BUILD}, 30101, ${BIG}, '2026-11-14T15:00:00Z', 100, 'awarded', null, null, false, false),
    (${BUILD}, 30102, ${BIG}, '2026-11-14T14:59:59Z', 100, 'awarded', 0.9000, 9, false, false),
    (${BUILD}, 30201, ${LOOSE}, '2026-12-01T02:00:00Z', 100, 'awarded', 0.5000, 7, false, false),
    (${BUILD}, 30202, ${LOOSE}, '2026-12-02T02:00:00Z', 100, 'awarded', 0.5000, 7, false, false),
    (${BUILD}, 30301, ${OLD_SIDO}, '2026-12-03T02:00:00Z', 100, 'awarded', 0.2000, 6, false, true);
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  select ${BUILD}, 30400 + n, ${BIG}, timestamptz '2026-12-05T02:00:00Z' + (n || ' hours')::interval, 100, 'not-awarded', false, false
    from generate_series(1, 5) as n;
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 68 where build_id = ${BUILD};
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id = ${BUILD};
`;

const tileDatabase = disposableDatabase({
  task: "issue1148-area-tile-map",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(tileSeed);
  },
});

describe("공고 지도 칸 지도 PostgreSQL 읽기(#1148)", () => {
  test("지난 30일 낙찰 공고를 칸마다 세고 시도 칸은 한 공고를 한 번, 배치 없는 코드는 칸 밖에 남기며 활성 build가 없으면 0이다", async () => {
    await tileDatabase.withDatabase(async ({ api, owner }) => {
      const tileMap = new AreaTileMap(new DrizzleAreaTileMapReader(drizzle({ client: api })));
      const read = areaTileMapV1ResponseSchema.parse(toAreaTileMapResponse(await Effect.runPromise(tileMap.read())));

      expect(read.period).toEqual({ fromKst: "2026-11-15", throughKst: "2026-12-14" });
      expect(read.meta).toEqual({
        lineage: {
          buildId: "1148", sourceReleaseId: "00000000-0000-4000-9000-000000001148", calcVersion: "mart-r13",
          computedAt: "2026-12-14T03:05:00Z", coverage: null, regionScheme: "eat:eligibility-area",
        },
        calculationVersion: "area-tile-map-1",
        // BIG 51(경계 첫 순간 포함) + LOOSE 2 + OLD_SIDO 1. 함께 연 SIDO 10건은 같은 공고라 더하지 않는다.
        sampleCount: 54,
      });

      // 시도 칸은 경남 안 코드(BIG 51 + LOOSE 2)를 한 공고 한 번씩 센다. 가운데는 0.1000 25건·0.2001 25건·0.5000 2건 → 0.2001.
      expect(read.sidos).toEqual([{
        area: { codeValueId: String(SIDO), code: "15000", scheme: "eat:eligibility-area", label: "경남/전체" },
        row: 3, column: 3,
        figures: {
          awardedCount: 53,
          participants: { kind: "value", value: "5.0", count: 52 },
          aboveFloorPp: { kind: "value", value: { value: "0.2001", unit: "percentage-points" }, count: 52 },
        },
      }]);

      expect(read.grids).toHaveLength(1);
      const grid = read.grids[0]!;
      expect(grid.whole).toEqual({ awardedCount: 10, participants: { kind: "too-few", count: 10 }, aboveFloorPp: { kind: "too-few", count: 10 } });
      expect(grid.tiles).toEqual([
        {
          area: { codeValueId: String(BIG), code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, row: 1, column: 5,
          figures: {
            awardedCount: 51,
            participants: { kind: "value", value: "4.5", count: 50 },
            aboveFloorPp: { kind: "value", value: { value: "0.1501", unit: "percentage-points" }, count: 50 },
          },
        },
        {
          area: { codeValueId: String(QUIET), code: "15714", scheme: "eat:eligibility-area", label: null }, row: 1, column: 4,
          figures: { awardedCount: 0, participants: { kind: "too-few", count: 0 }, aboveFloorPp: { kind: "too-few", count: 0 } },
        },
      ]);

      expect(read.unplaced.map((entry) => [entry.area.code, entry.figures.awardedCount])).toEqual([["05000", 1], ["15999", 2]]);

      await owner.unsafe(`update mart.build set status = 'superseded', superseded_at = '2026-12-14T04:00:00Z' where build_id = ${BUILD}`);
      const empty = areaTileMapV1ResponseSchema.parse(toAreaTileMapResponse(await Effect.runPromise(tileMap.read())));
      expect(empty.period).toBeNull();
      expect(empty.meta.lineage.buildId).toBeNull();
      expect(empty.meta.sampleCount).toBe(0);
      expect(empty.sidos.map((tile) => [tile.area.code, tile.figures.awardedCount])).toEqual([["15000", 0]]);
      expect(empty.grids[0]!.tiles.map((tile) => [tile.area.code, tile.figures.awardedCount])).toEqual([["15653", 0], ["15714", 0]]);
      expect(empty.unplaced.map((entry) => entry.area.code)).toEqual(["05000"]);
    });
  }, 180_000);
});
