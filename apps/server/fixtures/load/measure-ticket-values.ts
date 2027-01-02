/**
 * @module 책임: 넣을 공고의 값을 처음 읽을 때(그 공고를 나눠 받는 모든 사업장의 번호 저장 포함)와 다시 읽을 때 걸리는 시간을 합성 DB에서 HTTP로 잰다(#1551, #1594).
 *
 * 사업장 1·4·10곳인 계정이 넣을 공고 한 쪽을 읽는다. 공고는 모두 한 지역이고 계정은 그 자리에 들었다. 같은 자리에 사업장 10곳인 다른 고객이 있는 경우도 함께 재서
 * 다른 고객의 번호까지 정하는 몫을 본다. 사업장마다 지난 1년에 공고 1,500건쯤 넣은 것으로 둔다. 합성 자료라 실제 업체와 공고가 들어 있지 않다. 컨테이너를
 * 띄우므로 `pnpm heavy`로 부른다.
 *
 * 쓰는 법: `bun fixtures/load/measure-ticket-values.ts <결과 JSON 경로>` (apps/server에서).
 */
import { writeFileSync } from "node:fs";

import { meV1Operations, myNoticeValuesV1Operations } from "@eatbid/contracts";

import { disposableDatabase, type TestSql } from "../disposable-database.fixture";
import { createAccount, registerShops, serve, summary, type Sample } from "./measured-account";
import { advanceAppIdentities, seedSyntheticVolume } from "./synthetic-seed";

const [resultPath] = process.argv.slice(2);
if (resultPath === undefined) throw new Error("쓰는 법: bun fixtures/load/measure-ticket-values.ts <결과 JSON 경로>");

const RUNS = 15;
const PAGES = [40, 100] as const;
/** 요청하는 계정의 사업장 수와, 같은 자리에 든 다른 고객의 사업장 수다. */
const CASES = [[1, 0], [4, 0], [10, 0], [10, 10]] as const;
/** 시군구로 나누는 도의 시군구 코드(`15033`)라 그 자체가 자리 지역이다. */
const SEAT_AREA = "433";

/** 하한 90% 공고 100건을 지금 열린 한 지역의 공고로 만들고, 업체 1~20의 지난 투찰을 늘리고, 그 업체들의 K2 목록 build를 세운다. */
const ticketSeed = `
  set session_replication_role = replica;
  create temporary table target as
    select snapshot.auction_attempt_id, snapshot.terms_revision_id as revision_id, row_number() over (order by snapshot.auction_attempt_id) as n
      from mart.open_auction_snapshot snapshot where snapshot.build_id = 9201 order by snapshot.auction_attempt_id limit 100;
  update core.auction_revision revision set floor_rate = 90, base_amount = 3000000 + target.n * 137003, posted_at = '2026-11-28T03:00:00Z', opened_at = '2026-12-04T02:00:00Z',
         deadline_at = '2026-12-04T01:00:00Z'
    from target where revision.auction_attempt_id = target.auction_attempt_id;
  update mart.open_auction_snapshot snapshot set floor_rate = 90, base_amount = 3000000 + target.n * 137003, closes_at = '2026-12-04T01:00:00Z', opens_at = '2026-12-04T02:00:00Z'
    from target where snapshot.auction_attempt_id = target.auction_attempt_id;
  delete from core.auction_revision_code_value link using target where link.auction_revision_id = target.revision_id and link.role = 'eligibility_area';
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) select revision_id, ${SEAT_AREA}, 'eligibility_area' from target;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, currency, bid_rate, source_status_code_value_id, observation_id)
  select revision.auction_revision_id, revision.auction_attempt_id, revision.opened_at, 100 + party, party, party, 900000, 'KRW', 90.100, 1326, revision.auction_revision_id
    from core.auction_revision revision cross join generate_series(1, 20) party
   where revision.opened_at >= '2025-12-01' and revision.opened_at < '2026-11-28' and (revision.auction_attempt_id * 31 + party * 17) % 5 = 0;
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at, computed_at, activated_at, row_count) overriding system value
  values (9901, 'learned_pick_model', md5('ticket')::uuid, 'lp-1', repeat('a', 40), 'active', '2026-11-01', '2026-11-01', '2026-11-01', '2026-11-01', 1),
         (9902, 'learned_pick_value', md5('ticket')::uuid, 'lp-1', repeat('b', 40), 'active', '2026-11-29', '2026-11-29', '2026-11-29', '2026-11-29', 1000);
  insert into mart.learned_pick_model
    (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by, research_freeze_sha256, research_code_hash, train_from_month_kst, train_to_month_kst,
     validation_month_kst, validation_b0_ratio, lambda_value, chosen_step, train_unit_count, past_round_count, memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
  values (9901, '2026-11-01', '\\x6e707a'::bytea, 'npz-v1', repeat('0123', 16), 'research-freeze', repeat('5', 64), 'c31b5654dfefd367', '2025-06-01', '2026-09-01', '2026-10-01',
     1.047613, 1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
  insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome) select 9902, party, 'computed' from generate_series(1, 20) party;
  insert into mart.learned_pick_value
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id, ticket_multiples, computed_in_build_id)
  select 9902, party, target.auction_attempt_id, target.revision_id, own.cell, 0.5, 300, 9901,
         array(select (own.cell + step * 13)::smallint from generate_series(0, 19) step order by step), 9902
    from generate_series(1, 20) party cross join target cross join lateral (select 9900 + (party * 7 + target.n * 3) % 40 as cell) own;
  drop table target;
  set session_replication_role = origin;
`;

/** 저장한 번호와 화면 장부를 비워 다음 요청을 처음 읽는 요청으로 만든다. 배정 표는 추가 전용이라 트리거를 끄고 지운다. */
const forget = (owner: TestSql) => owner.unsafe(`
  set session_replication_role = replica; truncate app.value_split_assignment; delete from app.bid_display_record; set session_replication_role = origin;`);

const results: Record<string, unknown>[] = [];
await disposableDatabase({
  task: "1551-measure",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedSyntheticVolume(owner as never);
    await owner.unsafe(ticketSeed);
    await advanceAppIdentities(owner as never);
  },
}).withDatabase(async (database) => {
  const { owner } = database;
  const account = await createAccount(database, [SEAT_AREA]);
  const neighbour = await createAccount(database, [SEAT_AREA], "ticket-neighbour");
  const auctions = await owner<{ id: string }[]>`
    select auction_attempt_id::text as id from mart.learned_pick_value where build_id = 9902 and supplier_party_id = 1 order by auction_attempt_id`;
  await serve(database, async (request) => {
    await request(meV1Operations.listMyBusinesses.buildPath({ path: undefined }));
    for (const [shops, neighbours] of CASES) {
      await forget(owner);
      await registerShops(owner, account, shops);
      await registerShops(owner, neighbour, neighbours, 11);
      for (const page of PAGES) {
        const path = myNoticeValuesV1Operations.getMyNoticeValues.buildPath({ path: undefined, query: { ids: auctions.slice(0, page).map((row) => row.id) } });
        // 첫 요청은 연결과 질의 준비를 함께 재므로 버린다.
        await request(path);
        const first: Sample[] = [];
        const again: Sample[] = [];
        for (let run = 0; run < RUNS; run += 1) {
          await forget(owner);
          first.push(await request(path));
          again.push(await request(path));
        }
        const values = (first[0]!.body.match(/"state":"value"/gu) ?? []).length;
        const [stored] = await owner<{ count: number }[]>`select count(*)::int as count from app.value_split_assignment`;
        results.push({ shops, neighbours, page, values, stored: stored?.count, first: summary(first), again: summary(again) });
        console.log(JSON.stringify(results.at(-1)));
      }
    }
  });
});
writeFileSync(resultPath, `${JSON.stringify(results, null, 2)}\n`);
