// docker PostgreSQL이 필요한 통합 테스트다. 참가 가능 지역 미리보기의 과거 창 숫자가 지역 회차 mart의 마감 시각에서 세든, 그 열이
// 없는 옛 build라 core에서 세든 같은 규칙으로 나오는지 본다(#1014, ADR 0125).
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { coverageWindowQuery } from "../modules/procurement/infrastructure/drizzle/region-coverage-queries";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { seedOwnBid } from "../../fixtures/own-bid.fixture";

const AREA = 7763n;
const OTHER = 7764n;
const BUILD = 1014n;
const OLD_BUILD = 1015n;
const AS_OF = Temporal.Instant.from("2026-09-20T03:00:00Z");

/**
 * own-bid 회차 둘(8104·8106)이 같은 KST 날(2026-09-07) 마감이고 AREA에 걸린다. mart에는 core에 없는 공고 하나(8199, 다른 날)를 더
 * 넣어 어느 갈래가 돌았는지 숫자로 가른다. OTHER는 고르지 않은 지역이다.
 */
const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7760, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${AREA}, 7760, '15653'), (${OTHER}, 7760, '15654');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9104, ${AREA}, 'eligibility_area'), (9106, ${AREA}, 'eligibility_area'), (9106, ${OTHER}, 'eligibility_area');
  update core.auction_revision set deadline_at = '2026-09-07T05:00:00Z' where auction_revision_id = 9104;
  update core.auction_revision set deadline_at = '2026-09-07T06:00:00Z' where auction_revision_id = 9106;
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000001014', 'eat-1014', 'release-1014', 'planned', '2026-09-20T02:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (${BUILD}, 'eligibility_round', '00000000-0000-4000-9000-000000001014', 'mart-r13', '${"b".repeat(40)}',
    'eat:eligibility-area', 'building', '2026-09-20T02:00:00Z', '2026-09-20T02:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido, deadline_at)
  values (${BUILD}, 8104, ${AREA}, '2026-09-08T05:00:00Z', 41, 'unknown', false, false, '2026-09-07T05:00:00Z'),
    (${BUILD}, 8106, ${AREA}, '2026-09-10T05:00:00Z', 43, 'unknown', true, false, '2026-09-07T06:00:00Z'),
    (${BUILD}, 8106, ${OTHER}, '2026-09-10T05:00:00Z', 43, 'unknown', true, false, '2026-09-07T06:00:00Z'),
    (${BUILD}, 8199, ${AREA}, '2026-09-12T05:00:00Z', 41, 'unknown', false, false, '2026-09-11T05:00:00Z');
  update mart.build set status = 'verified', computed_at = '2026-09-20T02:05:00Z', row_count = 4 where build_id = ${BUILD};
  update mart.build set status = 'active', activated_at = '2026-09-20T02:06:00Z' where build_id = ${BUILD};
`;

const coverageDatabase = disposableDatabase({
  task: "issue1014-region-coverage",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(seed);
  },
});

type WindowRow = { days_with_auctions: number; median_day_count: number | null; peak_date: string | null; peak_count: number | null };

describe("참가 가능 지역 미리보기의 과거 창(#1014)", () => {
  test("활성 지역 회차 mart에 마감 시각이 있으면 그 줄에서 공고 단위로 세고, 없으면 core에서 같은 규칙으로 센다", async () => {
    await coverageDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const window = async (codeValueIds: readonly bigint[]): Promise<WindowRow | undefined> => {
        const result = await database.execute(coverageWindowQuery({ asOf: AS_OF, windowStart: AS_OF.subtract({ hours: 24 * 90 }), codeValueIds }));
        return (result as unknown as WindowRow[])[0];
      };

      // mart 갈래: 8106은 두 지역에 걸려도 한 번 센다. 8199는 mart에만 있어 mart 갈래가 돌았다는 표지다.
      expect(await window([AREA, OTHER])).toEqual({ days_with_auctions: 2, median_day_count: 1, peak_date: "2026-09-07", peak_count: 2 });
      expect(await window([OTHER])).toEqual({ days_with_auctions: 1, median_day_count: 1, peak_date: "2026-09-07", peak_count: 1 });

      // 마감 열이 생기기 전 build(값 없음)면 core에서 센다. 8199는 core에 없으므로 9월 7일 두 건만 남는다.
      // 활성 build의 줄은 고칠 수 없다(트리거). 운영과 같은 꼴로, 마감 열 없이 만든 build를 새로 세워 활성으로 바꾼다.
      await owner.unsafe(`
        insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
        values ('00000000-0000-4000-9000-000000001015', 'eat-1015', 'release-1015', 'planned', '2026-09-20T02:30:00Z');
        insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
        overriding system value
        values (${OLD_BUILD}, 'eligibility_round', '00000000-0000-4000-9000-000000001015', 'mart-r13', '${"c".repeat(40)}',
          'eat:eligibility-area', 'building', '2026-09-20T02:30:00Z', '2026-09-20T02:30:00Z');
        insert into mart.eligibility_round
          (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
        select ${OLD_BUILD}, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido
          from mart.eligibility_round where build_id = ${BUILD};
        update mart.build set status = 'verified', computed_at = '2026-09-20T02:35:00Z', row_count = 4 where build_id = ${OLD_BUILD};
        update mart.build set status = 'superseded', superseded_at = '2026-09-20T02:36:00Z' where build_id = ${BUILD};
        update mart.build set status = 'active', activated_at = '2026-09-20T02:36:00Z' where build_id = ${OLD_BUILD};
      `);
      expect(await window([AREA, OTHER])).toEqual({ days_with_auctions: 1, median_day_count: 2, peak_date: "2026-09-07", peak_count: 2 });
      expect(await window([OTHER])).toEqual({ days_with_auctions: 1, median_day_count: 1, peak_date: "2026-09-07", peak_count: 1 });
    });
  }, 120_000);
});
