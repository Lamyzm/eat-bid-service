// docker PostgreSQL이 필요한 통합 테스트다. 업체 회차 mart와 참가제한지역 회차 mart의 활성 build만 심고, 최근 넣은 지역 SQL이 서로 다른 공고를 지역마다
// 한 번씩 세는지, 창 밖·물린 build의 줄을 빼는지, 많은 순·코드 순으로 자르는지를 운영 최소 권한 역할(`api`)로 확인한다(#1246).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../platform/database/unit-of-work";
import { DrizzleRecentBidAreaReader } from "../modules/procurement/notice-board/infrastructure/drizzle/drizzle-recent-bid-area-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";

const GYEONGNAM_ALL = 9_100n;
const GIMHAE = 9_101n;
const CHANGWON = 9_102n;
const POHANG = 9_201n;
const RELEASE = "00000000-0000-4000-9000-000000001246";

/**
 * 업체 71·72는 한 계정의 두 사업장이다. 8101은 둘 다 넣었고 김해·경남 전체에 열렸다. 8102는 71만, 8104는 72만 넣었다. 8103은 창 밖(석 달 전)이고,
 * 8105는 물린 build에만 있다. 그래서 김해 2(8101·8102), 경남 전체 1, 포항 1이고 창원(8103)은 없다.
 */
const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (21, 'eat:eligibility-area', 'eat', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM_ALL}, 21, '15000'), (${GIMHAE}, 21, '15653'), (${CHANGWON}, 21, '15714'), (${POHANG}, 21, '14111');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat-1246', 'release-1246', 'planned', '2026-12-22T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1246, 'firm_round_entry', '${RELEASE}', 'firm-round-1', '${"b".repeat(40)}', null, 'building',
      '2026-12-22T03:00:00Z', '2026-12-22T03:00:00Z'),
    (1247, 'eligibility_round', '${RELEASE}', 'eligibility-round-1', '${"a".repeat(40)}', 'eat:eligibility-area', 'building',
      '2026-12-22T03:00:00Z', '2026-12-22T03:00:00Z'),
    (1245, 'firm_round_entry', '${RELEASE}', 'firm-round-0', '${"b".repeat(40)}', null, 'building',
      '2026-12-21T03:00:00Z', '2026-12-21T03:00:00Z');
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, result,
     winner_supplier_party_id)
  values
    (1246, 71, '2026-12-10T05:00:00Z', 8101, 41, 5, 1, 'not-awarded', null),
    (1246, 72, '2026-12-10T05:00:00Z', 8101, 41, 5, 1, 'not-awarded', null),
    (1246, 71, '2026-12-11T05:00:00Z', 8102, 41, 4, 1, 'not-awarded', null),
    (1246, 71, '2026-09-01T05:00:00Z', 8103, 41, 3, 1, 'not-awarded', null),
    (1246, 72, '2026-12-12T05:00:00Z', 8104, 42, 6, 1, 'not-awarded', null),
    (1245, 71, '2026-12-13T05:00:00Z', 8105, 41, 2, 1, 'not-awarded', null);
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  values
    (1247, 8101, ${GIMHAE}, '2026-12-10T05:00:00Z', 41, 'not-awarded', true, false),
    (1247, 8101, ${GYEONGNAM_ALL}, '2026-12-10T05:00:00Z', 41, 'not-awarded', true, true),
    (1247, 8102, ${GIMHAE}, '2026-12-11T05:00:00Z', 41, 'not-awarded', false, false),
    (1247, 8103, ${CHANGWON}, '2026-09-01T05:00:00Z', 41, 'not-awarded', false, false),
    (1247, 8104, ${POHANG}, '2026-12-12T05:00:00Z', 42, 'not-awarded', false, false),
    (1247, 8105, ${CHANGWON}, '2026-12-13T05:00:00Z', 41, 'not-awarded', false, false);
  update mart.build set status = 'verified', computed_at = '2026-12-21T03:05:00Z', row_count = 1 where build_id = 1245;
  update mart.build set status = 'verified', computed_at = '2026-12-22T03:05:00Z', row_count = 6 where build_id in (1246, 1247);
  update mart.build set status = 'active', activated_at = '2026-12-21T03:06:00Z' where build_id = 1245;
  update mart.build set status = 'superseded', superseded_at = '2026-12-22T03:06:00Z' where build_id = 1245;
  update mart.build set status = 'active', activated_at = '2026-12-22T03:06:00Z' where build_id in (1246, 1247);
`;

const recentAreasDatabase = disposableDatabase({
  task: "1246-recent-bid-areas",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

const window = {
  openedFrom: Temporal.Instant.from("2026-09-24T03:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-12-23T03:00:00Z"),
};

describe("최근 넣은 지역 PostgreSQL 읽기(#1246)", () => {
  test("두 사업장이 함께 넣은 공고는 한 번, 지역이 둘인 공고는 지역마다 한 번 세고 창 밖·물린 build 줄은 빼며 두 build 계보를 낸다", async () => {
    await recentAreasDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const reader = new DrizzleRecentBidAreaReader();
      const counted = await snapshot.run((handle) => reader.countAreas(handle, { supplierPartyIds: [71n, 72n], ...window, limit: 6 }));
      expect(counted.areas.map((entry) => [entry.area.codeValueId, entry.area.code, entry.count])).toEqual([
        [GIMHAE, "15653", 2],
        [POHANG, "14111", 1],
        [GYEONGNAM_ALL, "15000", 1],
      ]);
      expect(counted.firmRoundLineage?.buildId).toBe(1246n);
      expect(counted.eligibilityRoundLineage?.buildId).toBe(1247n);

      const top = await snapshot.run((handle) => reader.countAreas(handle, { supplierPartyIds: [71n, 72n], ...window, limit: 1 }));
      expect(top.areas.map((entry) => entry.area.codeValueId)).toEqual([GIMHAE]);
      const none = await snapshot.run((handle) => reader.countAreas(handle, { supplierPartyIds: [], ...window, limit: 6 }));
      expect(none.areas).toEqual([]);
      expect(none.firmRoundLineage?.buildId).toBe(1246n);
    });
    await recentAreasDatabase.expectOwnedContainersCleanedUp();
  }, 180_000);
});
