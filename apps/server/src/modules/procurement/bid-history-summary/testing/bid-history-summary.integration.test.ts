// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 요약 build에 품목 라벨과 다리를 얹고 업체 회차·참가제한지역 회차 mart의 활성
// build를 심어, 지난 1년 넣은 공고 요약 SQL이 업체마다의 수와 합친 수를 따로 세는지, 빈 품목·못 읽은 품목·모르는 지역을 가르는지, 창 밖·물린 build의
// 줄을 빼는지, 묻지 않은 업체의 줄이 섞이지 않는지를 운영 최소 권한 역할(`api`)로 확인한다(#1325).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { BidHistoryTallyRecord } from "../application/bid-history-reader";
import { bidHistoryWindow } from "../application/summarize-my-bid-history";
import { DrizzleBidHistoryReader } from "../infrastructure/drizzle/drizzle-bid-history-reader";
import { disposableDatabase, type DisposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, NEXT_BUILD_ID, seedOwnBid } from "../../../../../fixtures/own-bid.fixture";

const GYEONGNAM_ALL = 9_100n;
const GIMHAE = 9_101n;
const CHANGWON = 9_102n;
const POHANG = 9_201n;
const MEAT = 7_691n;
const PRODUCE = 7_692n;
const SEAFOOD = 7_693n;
const RELEASE = "00000000-0000-4000-9000-000000001325";
/** 지금은 2026-12-24 12:00 KST이고 창은 2025-12-25 0시(KST)부터다. */
const window = bidHistoryWindow(Temporal.Instant.from("2026-12-24T03:00:00Z"));

/**
 * 업체 71·72는 한 계정의 두 사업장이고 73은 넣은 기록이 없다. 74는 8101에 함께 넣은, 묻지 않은 남의 업체다.
 *
 * - 8101: 둘 다 넣음, 김해·경남 전체, 육류·농산물
 * - 8102: 71, 김해, 육류. 창이 시작하는 순간에 개찰했다.
 * - 8103: 72, 포항, 품목 칸이 비었다.
 * - 8104: 71, 지역을 읽지 못함(물린 지역 build에만 창원이 있다), 라벨은 있으나 원자로 읽지 못함
 * - 8199: 72, 포항, 회차 요약에 아직 없음
 * - 8105: 71, 창이 시작하기 1초 전 개찰. 8106: 71, 물린 업체 회차 build에만 있다. 8107: 71, 창이 끝나는 순간 개찰. 셋은 세지 않는다.
 * - 8101의 수산물은 활성이 아닌 회차 요약 build의 다리에만 있어 세지 않는다.
 */
const itemSeed = `
  update mart.org_round_summary set item_label = '육류 , 농산물' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary set item_label = '육류' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id in (8102, 8105, 8106);
  update mart.org_round_summary set item_label = null where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8103;
  update mart.org_round_summary set item_label = '모르는 낱말' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8104;
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7690, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${MEAT}, 7690, '육류'), (${PRODUCE}, 7690, '농산물'),
    (${SEAFOOD}, 7690, '수산물');
  insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
  values (${ACTIVE_BUILD_ID}, 8101, ${PRODUCE}), (${ACTIVE_BUILD_ID}, 8101, ${MEAT}), (${ACTIVE_BUILD_ID}, 8102, ${MEAT}),
    (${ACTIVE_BUILD_ID}, 8105, ${MEAT}), (${ACTIVE_BUILD_ID}, 8106, ${MEAT}), (${NEXT_BUILD_ID}, 8101, ${SEAFOOD});
`;

const roundSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7680, 'eat:eligibility-area', 'eat', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM_ALL}, 7680, '15000'), (${GIMHAE}, 7680, '15653'), (${CHANGWON}, 7680, '15714'), (${POHANG}, 7680, '14111');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat-1325', 'release-1325', 'planned', '2026-12-23T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1325, 'firm_round_entry', '${RELEASE}', 'firm-round-1', '${"b".repeat(40)}', null, 'building',
      '2026-12-23T03:00:00Z', '2026-12-23T03:00:00Z'),
    (1326, 'eligibility_round', '${RELEASE}', 'eligibility-round-1', '${"a".repeat(40)}', 'eat:eligibility-area', 'building',
      '2026-12-23T03:00:00Z', '2026-12-23T03:00:00Z'),
    (1324, 'firm_round_entry', '${RELEASE}', 'firm-round-0', '${"b".repeat(40)}', null, 'building',
      '2026-12-22T03:00:00Z', '2026-12-22T03:00:00Z'),
    (1323, 'eligibility_round', '${RELEASE}', 'eligibility-round-0', '${"a".repeat(40)}', 'eat:eligibility-area', 'building',
      '2026-12-22T03:00:00Z', '2026-12-22T03:00:00Z');
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, result,
     winner_supplier_party_id)
  values
    (1325, 71, '2026-12-10T05:00:00Z', 8101, 41, 5, 1, 'not-awarded', null),
    (1325, 72, '2026-12-10T05:00:00Z', 8101, 41, 5, 1, 'not-awarded', null),
    (1325, 71, '2025-12-24T15:00:00Z', 8102, 41, 4, 1, 'not-awarded', null),
    (1325, 72, '2026-06-01T05:00:00Z', 8103, 41, 3, 1, 'not-awarded', null),
    (1325, 71, '2026-07-01T05:00:00Z', 8104, 41, 6, 1, 'not-awarded', null),
    (1325, 72, '2026-12-11T05:00:00Z', 8199, 42, 6, 1, 'not-awarded', null),
    (1325, 71, '2025-12-24T14:59:59Z', 8105, 41, 2, 1, 'not-awarded', null),
    (1325, 71, '2026-12-24T03:00:00Z', 8107, 41, 5, 1, 'not-awarded', null),
    (1325, 74, '2026-12-10T05:00:00Z', 8101, 41, 5, 1, 'not-awarded', null),
    (1324, 71, '2026-12-13T05:00:00Z', 8106, 41, 2, 1, 'not-awarded', null);
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  values
    (1326, 8101, ${GIMHAE}, '2026-12-10T05:00:00Z', 41, 'not-awarded', true, false),
    (1326, 8101, ${GYEONGNAM_ALL}, '2026-12-10T05:00:00Z', 41, 'not-awarded', true, true),
    (1326, 8102, ${GIMHAE}, '2025-12-24T15:00:00Z', 41, 'not-awarded', false, false),
    (1326, 8103, ${POHANG}, '2026-06-01T05:00:00Z', 41, 'not-awarded', false, false),
    (1326, 8199, ${POHANG}, '2026-12-11T05:00:00Z', 42, 'not-awarded', false, false),
    (1326, 8105, ${CHANGWON}, '2025-12-24T14:59:59Z', 41, 'not-awarded', false, false),
    (1326, 8106, ${CHANGWON}, '2026-12-13T05:00:00Z', 41, 'not-awarded', false, false),
    (1326, 8107, ${CHANGWON}, '2026-12-24T03:00:00Z', 41, 'not-awarded', false, false),
    (1323, 8104, ${CHANGWON}, '2026-07-01T05:00:00Z', 41, 'not-awarded', false, false);
  update mart.build set status = 'verified', computed_at = '2026-12-22T03:05:00Z', row_count = 1 where build_id in (1323, 1324);
  update mart.build set status = 'verified', computed_at = '2026-12-23T03:05:00Z', row_count = 9 where build_id = 1325;
  update mart.build set status = 'verified', computed_at = '2026-12-23T03:05:00Z', row_count = 8 where build_id = 1326;
  update mart.build set status = 'active', activated_at = '2026-12-22T03:06:00Z' where build_id in (1323, 1324);
  update mart.build set status = 'superseded', superseded_at = '2026-12-23T03:06:00Z' where build_id in (1323, 1324);
  update mart.build set status = 'active', activated_at = '2026-12-23T03:06:00Z' where build_id in (1325, 1326);
`;

const historyDatabase = disposableDatabase({
  task: "1325-bid-history",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(itemSeed); } });
    await owner.unsafe(roundSeed);
  },
});

function tallyFor(api: DisposableDatabase["api"], supplierPartyIds: readonly bigint[]) {
  const database = drizzle({ client: api });
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  return snapshot.run((handle) => new DrizzleBidHistoryReader().tally(handle, { supplierPartyIds, ...window }));
}

/** 지역·품목을 id와 수로만 줄여 한눈에 견준다. */
const brief = (tally: BidHistoryTallyRecord | null | undefined) => tally === null || tally === undefined ? tally : {
  notices: tally.noticeCount,
  areas: tally.areas.map((entry) => [entry.area.codeValueId, entry.count]),
  unknownArea: tally.unknownAreaCount,
  items: tally.items.map((entry) => [entry.itemCodeValueId, entry.item, entry.count]),
  emptyItem: tally.emptyItemCount,
  unknownItem: tally.unknownItemCount,
};

describe("지난 1년 넣은 공고 요약 PostgreSQL 읽기(#1325)", () => {
  test("업체마다의 수와 합친 수를 따로 세고 함께 넣은 공고는 합친 수에서 한 번이며, 모르는 지역·빈 품목·못 읽은 품목을 가른다", async () => {
    await historyDatabase.withDatabase(async ({ api, owner }) => {
      const record = await tallyFor(api, [71n, 72n, 73n]);
      expect(brief(record.tallies?.total)).toEqual({
        notices: 5,
        areas: [[POHANG, 2], [GIMHAE, 2], [GYEONGNAM_ALL, 1]],
        unknownArea: 1,
        items: [[MEAT, "육류", 2], [PRODUCE, "농산물", 1]],
        emptyItem: 1,
        unknownItem: 2,
      });
      expect([...record.tallies?.bySupplierParty.keys() ?? []].sort()).toEqual([71n, 72n]);
      expect(brief(record.tallies?.bySupplierParty.get(71n))).toEqual({
        notices: 3,
        areas: [[GIMHAE, 2], [GYEONGNAM_ALL, 1]],
        unknownArea: 1,
        items: [[MEAT, "육류", 2], [PRODUCE, "농산물", 1]],
        emptyItem: 0,
        unknownItem: 1,
      });
      expect(brief(record.tallies?.bySupplierParty.get(72n))).toEqual({
        notices: 3,
        areas: [[POHANG, 2], [GYEONGNAM_ALL, 1], [GIMHAE, 1]],
        unknownArea: 0,
        items: [[MEAT, "육류", 1], [PRODUCE, "농산물", 1]],
        emptyItem: 1,
        unknownItem: 1,
      });
      expect([record.firmRoundLineage?.buildId, record.eligibilityRoundLineage?.buildId, record.roundSummaryLineage?.buildId])
        .toEqual([1325n, 1326n, ACTIVE_BUILD_ID]);

      const nothing = { total: null, bySupplierParty: new Map() };
      expect((await tallyFor(api, [73n])).tallies).toEqual(nothing);
      expect((await tallyFor(api, [])).tallies).toEqual(nothing);

      // 근거 하나가 물리고 새 build가 아직 없으면 남은 근거만으로 세지 않는다.
      await owner.unsafe("update mart.build set status = 'superseded', superseded_at = '2026-12-23T04:00:00Z' where build_id = 1326");
      const missing = await tallyFor(api, [71n, 72n]);
      expect(missing.tallies).toBeNull();
      expect(missing.eligibilityRoundLineage).toBeNull();
      expect(missing.firmRoundLineage?.buildId).toBe(1325n);
    });
    await historyDatabase.expectOwnedContainersCleanedUp();
  }, 180_000);
});
