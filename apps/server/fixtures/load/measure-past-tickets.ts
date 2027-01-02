/**
 * @module 책임: 지난 공고의 값이 나오는 화면을 처음 읽을 때와 다시 읽을 때 걸리는 시간을 합성 DB에서 HTTP로 잰다(#1571, #1594).
 *
 * 사업장 4·10곳인 계정이 홈, 결과, 값 방식 집계를 읽는다. 사업장마다 올해 하한 90% 공고 1,000건쯤에 넣었고 그 공고마다 K2 값 목록이 있으며, 마지막 석 달의
 * 공고에는 저장한 번호와 그 번호를 화면에서 본 기록도 있는 것으로 둔다. `처음`은 보관한 답이 없는 새 서버의 첫 요청이다. 합성 자료라 실제 업체와 공고가 들어 있지 않다. 컨테이너를
 * 띄우므로 `pnpm heavy`로 부른다.
 *
 * 쓰는 법: `bun fixtures/load/measure-past-tickets.ts <결과 JSON 경로>` (apps/server에서).
 */
import { writeFileSync } from "node:fs";

import { meV1Operations, myHomeV2Operations, myResultPeriodsV1Operations, myValueMethodWinsV1Operations } from "@eatbid/contracts";

import { disposableDatabase, type TestSql } from "../disposable-database.fixture";
import { createAccount, registerShops, serve, summary, type Account, type Sample } from "./measured-account";
import { advanceAppIdentities, seedSyntheticVolume } from "./synthetic-seed";

const [resultPath] = process.argv.slice(2);
if (resultPath === undefined) throw new Error("쓰는 법: bun fixtures/load/measure-past-tickets.ts <결과 JSON 경로>");

const FIRST_RUNS = 5;
const AGAIN_RUNS = 10;
const SHOP_COUNTS = [4, 10] as const;
const SCREENS = {
  홈: myHomeV2Operations.getMyHome.buildPath({ path: undefined }),
  결과: myResultPeriodsV1Operations.getMyResultPeriods.buildPath({ path: undefined }),
  "값 방식 한 해": myValueMethodWinsV1Operations.getMyValueMethodWins.buildPath({
    path: undefined, query: { fromMonth: "2025-12", throughMonth: "2026-11", include: ["selected-source"] },
  }),
} as const;

/** 업체 1~10의 올해 투찰을 늘리고, 그 업체가 넣은 공고마다 재생 성적과 K2 목록을 세운다. 열 곳의 K2가 자주 겹치게 스무 칸 안에 모은다. */
const pastSeed = `
  set session_replication_role = replica;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, amount, currency, bid_rate, source_status_code_value_id, observation_id)
  select revision.auction_revision_id, revision.auction_attempt_id, revision.opened_at, 100 + party, party, party, revision.base_amount * 0.901, 'KRW', 90.100, 1326, revision.auction_revision_id
    from core.auction_revision revision cross join generate_series(1, 10) party
   where revision.opened_at >= '2025-01-01' and revision.opened_at < '2026-11-28' and (revision.auction_attempt_id * 31 + party * 17) % 5 = 0;
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at, computed_at, activated_at, row_count) overriding system value
  values (9911, 'value_model_score', md5('past-ticket')::uuid, 'vcr5', repeat('c', 40), 'active', '2026-11-29', '2026-11-29', '2026-11-29', '2026-11-29', 1);
  insert into mart.value_model_score
    (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome, auction_count, expected_wins, replay_wins, expected_amount, replay_amount,
     actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount, wins_difference_low, wins_difference_high, amount_difference_low,
     amount_difference_high, computed_in_build_id, source_release_id, calc_version, computed_at)
  select 9911, party, month::date, model, model || '-v1', 'replay', 'computed', 90, 5, 5, 31000000, 30000000, 2, 2, 20000000, 19000000, -0.5, 2.75, -1500000, 23500000,
         9911, md5('past-ticket')::uuid, 'vcr5', '2026-11-29'
    from generate_series(1, 10) party cross join generate_series(timestamp '2025-11-01', timestamp '2026-11-01', interval '1 month') month
   cross join unnest(array['k2', 'v6', 'b0']) model;
  insert into mart.value_model_score_round
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id, multiple_ten_thousandths, replay_awarded, in_sample,
     ticket_multiples, computed_in_build_id, source_release_id, calc_version, computed_at)
  select distinct on (bid.supplier_party_id, bid.auction_attempt_id, model.id)
         9911, bid.supplier_party_id, bid.auction_attempt_id, revision.auction_revision_id, date_trunc('month', revision.opened_at at time zone 'Asia/Seoul')::date, model.id,
         own.cell + model.shift, bid.auction_attempt_id % 11 = 0, false,
         case when model.id = 'k2' then array(select (own.cell + step * 13)::smallint from generate_series(0, 19) step order by step) end,
         9911, md5('past-ticket')::uuid, 'vcr5', '2026-11-29'
    from core.bid_submission bid
    join core.auction_revision revision on revision.auction_revision_id = bid.auction_revision_id
   cross join lateral (select 9900 + (bid.supplier_party_id * 7 + bid.auction_attempt_id * 3) % 20 as cell) own
   cross join (values ('k2', 0), ('b0', 4), ('v6', 8)) model (id, shift)
   where bid.supplier_party_id <= 10 and revision.opened_at >= '2025-12-01' and revision.opened_at < '2026-11-28' and revision.floor_rate = 90
   order by bid.supplier_party_id, bid.auction_attempt_id, model.id, revision.auction_revision_id desc;
  analyze core.bid_submission;
  analyze mart.value_model_score_round;
  set session_replication_role = origin;
`;

/** 마지막 석 달의 공고에서 번호를 저장하고 화면에서 본 것으로 적는다. 배정 표는 추가 전용이라 트리거를 끄고 비운다. */
const storeTickets = (owner: TestSql, account: Account) => owner.unsafe(`
  with given as (
  insert into app.value_split_assignment
    (workspace_id, registered_business_id, business_number, auction_attempt_id, base_amount, assignment_sequence, ordering_bid_count, floor_rate,
     multiple_ten_thousandths, amount, reason, method, method_version, basis_supplier_party_id, rule_version, assigned_at)
  select business.workspace_id, business.registered_business_id, business.business_number, round.auction_attempt_id, revision.base_amount, line.sequence, 100, 90,
         9900 + line.sequence * 13, revision.base_amount * 0.9 + line.sequence, case line.sequence when 1 then 'own' else 'next' end, 'learned', 'k2-1',
         round.supplier_party_id, 'split-3', '2026-08-28T00:00:00Z'
    from mart.value_model_score_round round
    join core.auction_revision revision on revision.auction_revision_id = round.auction_revision_id and revision.opened_at >= '2026-09-01'
    join core.supplier_party party on party.supplier_party_id = round.supplier_party_id
    join core.code_value number on number.code_value_id = party.business_number_code_value_id
    join app.registered_business business on business.business_number = number.code and business.workspace_id = ${account.workspace}
   cross join lateral (select round.supplier_party_id::int as sequence) line
   where round.model_id = 'k2'
  returning workspace_id, auction_attempt_id, basis_supplier_party_id, method, method_version, floor_rate, multiple_ten_thousandths, assigned_at)
  insert into app.bid_display_record
    (workspace_id, auction_attempt_id, supplier_party_id, method, method_version, floor_rate, first_base_relative_rate, first_served_at, last_served_at)
  select workspace_id, auction_attempt_id, basis_supplier_party_id, method, method_version, floor_rate, floor_rate * multiple_ten_thousandths / 10000, assigned_at, assigned_at
    from given`);
const forgetTickets = (owner: TestSql) => owner.unsafe(
  "set session_replication_role = replica; truncate app.value_split_assignment; delete from app.bid_display_record; set session_replication_role = origin;");

const results: Record<string, unknown>[] = [];
await disposableDatabase({
  task: "1571-measure",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedSyntheticVolume(owner as never);
    await owner.unsafe(pastSeed);
    await advanceAppIdentities(owner as never);
  },
}).withDatabase(async (database) => {
  const { owner } = database;
  // 홈은 오늘 넣을 공고의 값도 묻는다. 열린 공고가 가장 많은 지역 다섯의 자리에 넣는다.
  const areas = await owner<{ id: string }[]>`
    select area.code_value_id::text as id
      from mart.open_auction_snapshot snapshot
      join core.auction_revision_code_value area on area.auction_revision_id = snapshot.terms_revision_id and area.role = 'eligibility_area'
     where snapshot.build_id = 9201 group by area.code_value_id order by count(*) desc, area.code_value_id limit 5`;
  const account = await createAccount(database, areas.map((area) => area.id));
  for (const shops of SHOP_COUNTS) {
    await forgetTickets(owner);
    await registerShops(owner, account, shops);
    await storeTickets(owner, account);
    const [size] = await owner<{ rounds: number; auctions: number; tickets: number }[]>`
      select count(*)::int as rounds, count(distinct auction_attempt_id)::int as auctions, (select count(*)::int from app.value_split_assignment) as tickets
        from mart.value_model_score_round where model_id = 'k2' and supplier_party_id <= ${shops}`;
    for (const [screen, path] of Object.entries(SCREENS)) {
      const first: Sample[] = [];
      const again: Sample[] = [];
      for (let run = 0; run < FIRST_RUNS; run += 1) {
        await serve(database, async (request) => {
          // 첫 요청은 연결까지 함께 재므로 다른 화면으로 먼저 연결을 연다.
          await request(meV1Operations.listMyBusinesses.buildPath({ path: undefined }));
          first.push(await request(path));
          if (run === 0) for (let count = 0; count < AGAIN_RUNS; count += 1) again.push(await request(path));
        });
      }
      results.push({ shops, ...size, screen, first: summary(first), again: summary(again) });
      console.log(JSON.stringify(results.at(-1)));
    }
  }
});
writeFileSync(resultPath, `${JSON.stringify(results, null, 2)}\n`);
