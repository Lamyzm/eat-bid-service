// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 요약 build 위에 품목 다리 행을 얹고, 참가제한지역 회차 mart build 하나를
// 더한다. 여기서만 확인되는 것은 SQL이다 — 여러 지역에 열린 회차가 점 하나·건수 하나인지, 다리 행 없는 회차가 제한 없음 칸인지, 상한을 넘을 때
// 해시 순 표본이 결정적인지, 품목별 달별 가운데가 numeric으로 정확히 반올림되는지(#1044).
import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS, nationalAwardPointsV1ResponseSchema, type NationalAwardPointsV1Response } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { ListNationalAwardPoints, type ListNationalAwardPointsInput } from "../modules/procurement/application/national-award-points";
import { DrizzleNationalAwardPointsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-national-award-points-reader";
import { toNationalAwardPointsResponse } from "../modules/procurement/presentation/http/national-award-points.presenter";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, seedOwnBid } from "../../fixtures/own-bid.fixture";

const AREA = 7651n;
const OTHER_AREA = 7652n;

/** 회차 요약 활성 build(601)의 품목 다리다. 8101은 원자 둘, 8102는 육류, 8103·8104는 다리 행이 없다(제한 없음). */
const bridgeSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7660, 'eatbid:auction-item', 'eatbid', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (7661, 7660, '육류'), (7662, 7660, '김치류');
  insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
  values (${ACTIVE_BUILD_ID}, 8101, 7661), (${ACTIVE_BUILD_ID}, 8101, 7662), (${ACTIVE_BUILD_ID}, 8102, 7661);
`;

/**
 * 지역 회차 mart build 하나다. 기준 시각은 2026-12-14 12:00 KST라 12달은 2025-12-15~2026-12-14다.
 * - 8101 두 지역에 열림(점 하나), 8102 육류, 8103·8104 제한 없음, 9001 회차 요약에 없음(품목 칸 없음) — 12달 안 낙찰 다섯
 * - 8105 유찰, 8106 12달 경계 하루 앞 — 빠진다
 */
const awardSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${AREA}, 7650, '15653'), (${OTHER_AREA}, 7650, '15000');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000001044', 'eat-1044', 'release-1044', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1044, 'eligibility_round', '00000000-0000-4000-9000-000000001044', 'eligibility-round-1', '${"a".repeat(40)}',
    'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, base_amount, currency,
     result, awarded_bid_rate, above_floor_pp, joint_area, whole_sido)
  values
    (1044, 8101, ${AREA}, '2026-12-01T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.5000, 0.5000, true, false),
    (1044, 8101, ${OTHER_AREA}, '2026-12-01T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.5000, 0.5000, true, false),
    (1044, 8102, ${AREA}, '2026-12-10T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.3000, 0.3000, false, false),
    (1044, 8103, ${OTHER_AREA}, '2026-11-05T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 89.9000, -0.1000, false, false),
    (1044, 8104, ${AREA}, '2026-11-20T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.2001, 0.2001, false, false),
    (1044, 9001, ${AREA}, '2026-12-05T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.4000, 0.4000, false, false),
    (1044, 8105, ${AREA}, '2026-12-02T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'not-awarded', null, null, false, false),
    (1044, 8106, ${AREA}, '2025-12-14T14:59:59Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.3000, 0.3000, false, false);
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 8 where build_id = 1044;
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id = 1044;
`;

const nationalDatabase = disposableDatabase({
  task: "issue1044-national-award-points",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(bridgeSeed); } });
    await owner.unsafe(awardSeed);
  },
});

const base: ListNationalAwardPointsInput = { period: "12m", areaCodeValueIds: null, items: null, itemUnrestricted: null, monthly: false };

const counts = (response: NationalAwardPointsV1Response) =>
  Object.fromEntries(response.facets.items.map((facet) => [facet.item.kind === "atom" ? facet.item.atom : "제한 없음", facet.count]));

describe("전국 낙찰 옅은 점 PostgreSQL 읽기(#1044)", () => {
  test("여러 지역에 열린 회차는 점 하나·건수 하나이고, 다리 행 없는 회차는 제한 없음 칸이며, 회차 요약에 없는 회차는 어느 품목 칸에도 들지 않는다", async () => {
    await nationalDatabase.withDatabase(async ({ api }) => {
      const useCase = new ListNationalAwardPoints(new DrizzleNationalAwardPointsReader(drizzle({ client: api })));
      const read = async (input: Partial<ListNationalAwardPointsInput>) =>
        nationalAwardPointsV1ResponseSchema.parse(toNationalAwardPointsResponse(await Effect.runPromise(useCase.execute({ ...base, ...input }))));

      const all = await read({});
      expect(all.points.map((point) => [point.openedAt, point.aboveFloorPp.value])).toEqual([
        ["2026-11-05T02:00:00Z", "-0.1000"],
        ["2026-11-20T02:00:00Z", "0.2001"],
        ["2026-12-01T02:00:00Z", "0.5000"],
        ["2026-12-05T02:00:00Z", "0.4000"],
        ["2026-12-10T02:00:00Z", "0.3000"],
      ]);
      expect(all.meta.sampleCount).toBe(5);
      expect(all.meta.period).toEqual({ period: "12m", fromKst: "2025-12-15", throughKst: "2026-12-14" });
      expect(all.meta.lineage.buildId).toBe("1044");
      expect(all.monthly).toBeNull();
      expect(all.facets.items.map((facet) => facet.item)).toEqual([
        ...AUCTION_ITEM_ATOMS.map((atom) => ({ kind: "atom" as const, atom })),
        { kind: "unrestricted" },
      ]);
      expect(counts(all)).toEqual({ 육류: 2, 가금류: 0, 농산물: 0, 수산물: 0, 가공식품: 0, 김치류: 1, 곡류: 0, 우유류: 0, "제한 없음": 2 });

      // 품목 거름은 점·표본 수에만 걸리고 칸 건수는 품목 거름을 뺀 조건이다.
      const meat = await read({ items: ["육류"] });
      expect(meat.meta.sampleCount).toBe(2);
      expect(meat.points.map((point) => point.openedAt)).toEqual(["2026-12-01T02:00:00Z", "2026-12-10T02:00:00Z"]);
      expect(counts(meat)).toEqual(counts(all));
      expect((await read({ items: ["김치류"], itemUnrestricted: "include" })).meta.sampleCount).toBe(3);
      const unrestricted = await read({ itemUnrestricted: "only" });
      expect(unrestricted.points.map((point) => point.openedAt)).toEqual(["2026-11-05T02:00:00Z", "2026-11-20T02:00:00Z"]);
      expect((await read({ items: ["가금류"] })).points).toEqual([]);

      // 지역 거름: 다른 지역에는 두 지역 회차 8101과 8103만 있다.
      const other = await read({ areaCodeValueIds: [OTHER_AREA] });
      expect(other.meta.sampleCount).toBe(2);
      expect(counts(other)).toMatchObject({ 육류: 1, 김치류: 1, "제한 없음": 1 });
      // 두 지역을 함께 골라도 8101은 한 번만 센다.
      expect((await read({ areaCodeValueIds: [AREA, OTHER_AREA] })).meta.sampleCount).toBe(5);

      // 6달 기간도 같은 build 기준 날짜에서 잰다.
      expect((await read({ period: "6m" })).meta.period).toEqual({ period: "6m", fromKst: "2026-06-15", throughKst: "2026-12-14" });
    });
  }, 180_000);

  test("달별 가운데는 품목 칸 × KST 달마다 percentile_cont(0.5)와 같은 값을 소수 넷째로 반올림하고, 건수 0인 달 줄은 없다", async () => {
    await nationalDatabase.withDatabase(async ({ api }) => {
      const useCase = new ListNationalAwardPoints(new DrizzleNationalAwardPointsReader(drizzle({ client: api })));
      const response = nationalAwardPointsV1ResponseSchema.parse(toNationalAwardPointsResponse(
        await Effect.runPromise(useCase.execute({ ...base, items: ["육류"], monthly: true })),
      ));
      expect(response.monthly?.map((row) => [
        row.item.kind === "atom" ? row.item.atom : "제한 없음", row.month, row.medianAboveFloorPp.value, row.count,
      ])).toEqual([
        // 0.5000과 0.3000의 가운데
        ["육류", "2026-12", "0.4000", 2],
        ["김치류", "2026-12", "0.5000", 1],
        // -0.1000과 0.2001의 가운데 0.05005 → 0에서 먼 쪽으로 0.0501. 품목 거름(육류)은 달별에 걸리지 않는다.
        ["제한 없음", "2026-11", "0.0501", 2],
      ]);
    });
  }, 180_000);

  test("상한을 넘으면 회차 번호 해시 순으로 결정적으로 뽑고 표본 수는 전체 수를 그대로 낸다", async () => {
    await nationalDatabase.withDatabase(async ({ api, owner }) => {
      const useCase = new ListNationalAwardPoints(new DrizzleNationalAwardPointsReader(drizzle({ client: api })), 2);
      const first = await Effect.runPromise(useCase.execute(base));
      const again = await Effect.runPromise(useCase.execute(base));
      expect(first.points).toHaveLength(2);
      expect(first.sampleCount).toBe(5);
      expect(again.points.map((point) => point.openedAt.toString())).toEqual(first.points.map((point) => point.openedAt.toString()));
      const expected = await owner.unsafe<{ opened_at: string }[]>(`
        select to_char(min(opened_at) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as opened_at
          from mart.eligibility_round
         where build_id = 1044 and result = 'awarded' and above_floor_pp is not null and opened_at >= '2025-12-14T15:00:00Z'
         group by auction_attempt_id
         order by hashint8(auction_attempt_id), auction_attempt_id
         limit 2`);
      expect(first.points.map((point) => point.openedAt.toString()).sort()).toEqual(expected.map((row) => row.opened_at).sort());
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await nationalDatabase.expectOwnedContainersCleanedUp();
  });
});
