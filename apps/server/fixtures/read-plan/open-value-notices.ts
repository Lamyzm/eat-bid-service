/**
 * @module 책임: 읽기 계획 검사의 합성 자료에 마감 전 공고와 K2 값 목록을 더하고, 요청 하나가 남긴 번호와 화면 장부를 지워 다음 요청이 그 공고를 처음 읽게 한다(#1594).
 *
 * 합성 자료의 공고는 모두 검사의 "지금"보다 먼저 마감한다. 그대로 재면 넣을 공고가 비고 값을 정하는 SQL이 하나도 나가지 않아, 값 operation이 상한을 넘어도
 * 검사가 통과한다. 통계를 주입한 뒤에 심으므로 reader 단위 계획 검사의 표본은 달라지지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TestSql } from "../disposable-database.fixture";

const MODEL_BUILD = 9801;
const VALUE_BUILD = 9802;
const RELEASE = "00000000-0000-4000-8000-000000001594";

/** 외래 키와 추가 전용 트리거를 끄고 고친다. 한 번에 보낸 문장들은 한 transaction이라 도중에 실패하면 아무것도 남지 않는다. */
const rewrite = (owner: TestSql, statements: string) =>
  owner.unsafe(`set session_replication_role = replica; ${statements}; set session_replication_role = origin;`);

/**
 * 활성 열린 공고 사진에서 오늘 개찰이 아닌 공고의 마감과 개찰을 이레 미뤄 열어 둔다. 연 공고에는 명단도 낙찰도 없어야 하므로 그 공고의 결과 줄은 지운다.
 * 하한 90% 공고에는 업체마다 값 스무 개 목록을 넣는다.
 */
export async function openValueNotices(owner: TestSql, input: { readonly supplierPartyIds: readonly bigint[]; readonly now: Temporal.Instant }): Promise<void> {
  const now = `timestamptz '${input.now.toString()}'`;
  const opened = "select auction_attempt_id from opened_notice";
  await rewrite(owner, `
    create temporary table opened_notice as
      select snapshot.auction_attempt_id, snapshot.terms_revision_id as auction_revision_id, snapshot.floor_rate, snapshot.base_amount, snapshot.build_id
        from mart.open_auction_snapshot snapshot join mart.build build on build.build_id = snapshot.build_id and build.status = 'active'
       where (snapshot.opens_at at time zone 'Asia/Seoul')::date < (${now} at time zone 'Asia/Seoul')::date;
    update core.auction_revision
       set deadline_at = deadline_at + interval '7 days', opened_at = opened_at + interval '7 days', posted_at = announced_at, source_status = '진행중'
     where auction_attempt_id in (${opened});
    update mart.open_auction_snapshot snapshot
       set closes_at = snapshot.closes_at + interval '7 days', opens_at = snapshot.opens_at + interval '7 days'
      from opened_notice notice where notice.auction_attempt_id = snapshot.auction_attempt_id and notice.build_id = snapshot.build_id;
    delete from core.bid_submission where auction_attempt_id in (${opened});
    delete from core.award_decision where auction_attempt_id in (${opened});
    delete from core.reserve_price_draw where auction_attempt_id in (${opened});
    delete from mart.org_round_summary_item where auction_attempt_id in (${opened});
    delete from mart.org_round_summary_item_reading where auction_attempt_id in (${opened});
    delete from mart.org_round_summary where auction_attempt_id in (${opened});

    insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at, computed_at, activated_at, row_count)
    overriding system value
    select build_id, mart_name, '${RELEASE}', 'lp-1', repeat('d', 40), 'active', ${now}, ${now}, ${now}, ${now}, 1
      from (values (${MODEL_BUILD}, 'learned_pick_model'), (${VALUE_BUILD}, 'learned_pick_value')) as learned (build_id, mart_name);
    insert into mart.learned_pick_model
      (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by, research_freeze_sha256, research_code_hash, train_from_month_kst,
       train_to_month_kst, validation_month_kst, validation_b0_ratio, lambda_value, chosen_step, train_unit_count, past_round_count, memory_window_months,
       memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
    values (${MODEL_BUILD}, '2026-12-01', '\\x6e707a'::bytea, 'npz-v1', repeat('9', 64), 'research-freeze', repeat('5', 64), 'c31b5654dfefd367',
       '2025-06-01', '2026-10-01', '2026-11-01', 1.047613, 1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
    insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome)
    select ${VALUE_BUILD}, firm, 'computed' from unnest(array[${input.supplierPartyIds.join(",")}]::bigint[]) firm;
    insert into mart.learned_pick_value
      (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths, expected_position_wins, memory_round_count,
       model_build_id, ticket_multiples, computed_in_build_id)
    select ${VALUE_BUILD}, firm, notice.auction_attempt_id, notice.auction_revision_id, own.cell, 0.5, 300, ${MODEL_BUILD},
           array(select (own.cell + step * 13)::smallint from generate_series(0, 19) step order by step), ${VALUE_BUILD}
      from unnest(array[${input.supplierPartyIds.join(",")}]::bigint[]) with ordinality as asked (firm, position)
      cross join opened_notice notice
      cross join lateral (select (9900 + (asked.position * 7 + notice.auction_attempt_id * 3) % 40)::int as cell) own
     where notice.floor_rate = 90.000 and notice.base_amount is not null;
    drop table opened_notice`);
  // 통계 사진에는 이 표들이 비어 있다. 비었다고 보고 세운 계획은 운영의 계획이 아니다.
  await owner.unsafe("analyze mart.learned_pick_model, mart.learned_pick_value_firm, mart.learned_pick_value");
  // planner는 실제 page 수에 (행 수 ÷ 적힌 page 수)를 곱해 행을 셈한다. 위에서 줄을 고쳐 쓰느라 page가 늘었으니 적힌 수를 실제에 맞춘다. 맞추지 않으면 그 표를
  // 읽는 모든 operation의 예상 행이 늘어난 page만큼 부푼다.
  const pages = "greatest(pg_relation_size(class.oid) / current_setting('block_size')::int, 1)";
  await owner.unsafe(`
    update pg_class class set relpages = ${pages} from pg_namespace namespace
     where namespace.oid = class.relnamespace and namespace.nspname in ('core', 'mart') and class.relkind in ('r', 'i') and class.reltuples > 0
       and class.relpages <> ${pages}`);
}

/** 공고 하나의 공고번호를 고친다. 활성 사진의 줄이라 트리거를 끈 채로 쓴다. */
export async function renumberNotice(owner: TestSql, notice: { readonly attempt: string; readonly build: string; readonly bidNo: string }): Promise<void> {
  const attempt = BigInt(notice.attempt).toString();
  await rewrite(owner, `
    update core.auction_revision set display_bid_no = '${notice.bidNo}' where auction_attempt_id = ${attempt};
    update mart.open_auction_snapshot set display_bid_no = '${notice.bidNo}' where auction_attempt_id = ${attempt} and build_id = ${BigInt(notice.build).toString()}`);
}

/** 지금까지 남은 화면 장부의 마지막 줄이다. 이 뒤의 줄만 검사가 남긴 것이다. */
export async function lastDisplayRecordId(owner: TestSql): Promise<string> {
  const [row] = await owner<{ id: string }[]>`select coalesce(max(bid_display_record_id), 0)::text as id from app.bid_display_record`;
  return row?.id ?? "0";
}

/** 앞 요청이 저장한 번호와 그 요청이 남긴 화면 장부를 지운다. 남겨 두면 다음 값 operation은 번호를 정하지 않아 가벼운 꼴로 재진다. */
export async function forgetGivenValues(owner: TestSql, displayRecordsAfter: string): Promise<void> {
  await rewrite(owner, `delete from app.value_split_assignment; delete from app.bid_display_record where bid_display_record_id > ${BigInt(displayRecordsAfter).toString()}`);
}

export async function givenNumberCount(owner: TestSql): Promise<number> {
  const [row] = await owner<{ count: number }[]>`select count(*)::int as count from app.value_split_assignment`;
  return row?.count ?? 0;
}
