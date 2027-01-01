/**
 * @module 책임: 활성 학습 맞춤 값 build에서 (업체, 공고 목록)의 값·모형 근거·입력 열 일치·활성 모형 유무를 한 문장으로 읽는 SQL과,
 * 값이 쓴 개정본과 최신 개정본의 K2 입력 열을 견주는 비교식 표를 소유한다(ADR 0076 결정 6).
 *
 * 한 문장으로 읽는 이유는 값 build가 요청 사이에 바뀔 수 있어서다. 값 줄·build 계산 시각·모형 근거를 따로 읽으면 다른 build를 섞어 판과
 * 값이 어긋난다.
 */
import { sql, type SQL } from "drizzle-orm";

import { UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { LearnedPickObservableInput } from "../../domain/learned-pick-table";

export const LEARNED_PICK_VALUE_MART = "learned_pick_value";
const LEARNED_PICK_MODEL_MART = "learned_pick_model";

type Comparison = (used: SQL, latest: SQL) => SQL;

const scalar = (column: string): Comparison => (used, latest) =>
  sql`${used}.${sql.raw(column)} is not distinct from ${latest}.${sql.raw(column)}`;

/** 코드 열은 role마다 code value id 집합으로 견준다. 품목처럼 한 role에 여러 줄이 서는 열도 순서와 무관하게 같다. */
function codeSet(revision: SQL, role: string): SQL {
  return sql`(select coalesce(array_agg(code.code_value_id order by code.code_value_id), '{}'::bigint[])
                from core.auction_revision_code_value code
               where code.auction_revision_id = ${revision}.auction_revision_id and code.role = ${role})`;
}

const codes = (role: string): Comparison => (used, latest) => sql`${codeSet(used, role)} = ${codeSet(latest, role)}`;

function purchaserSet(revision: SQL): SQL {
  return sql`(select coalesce(array_agg(buyer.organization_id order by buyer.organization_id), '{}'::bigint[])
                from core.auction_organization buyer
               where buyer.auction_revision_id = ${revision}.auction_revision_id and buyer.role = 'purchaser')`;
}

/**
 * 연구 `OBSERVABLE` 열 이름마다 core 개정본의 비교식이다. 키가 공유 목록(`tools/learned-pick/observable-inputs.json`)과 같은지는
 * 테스트가 지킨다 — 목록에 열이 늘었는데 여기 비교가 없으면 바뀐 공고에 옛 값을 낸다. 시각은 순간으로 견준다. 연구는 KST 표기로
 * 만들지만 같은 순간이면 같은 표기이고, 다른 순간을 같다고 보지 않는 쪽이 안전하다.
 */
export const LEARNED_PICK_INPUT_COMPARISONS: Readonly<Record<LearnedPickObservableInput, Comparison>> = {
  floor_rate: scalar("floor_rate"),
  base_amount: scalar("base_amount"),
  announced_kst: scalar("announced_at"),
  deadline_kst: scalar("deadline_at"),
  opened_kst: scalar("opened_at"),
  purchaser_organization_id: (used, latest) => sql`${purchaserSet(used)} = ${purchaserSet(latest)}`,
  eligibility_area: codes("eligibility_area"),
  location_sido: codes("location_sido"),
  location_sigungu: codes("location_sigungu"),
  award_method: codes("award_method"),
  planned_price_method: codes("planned_price_method"),
  solo_bid_method: codes("solo_bid_method"),
  item: codes("item"),
  main_item_restriction: codes("main_item_restriction"),
  certification_kind: codes("certification_kind"),
  announcement_change_kind: codes("announcement_change_kind"),
  has_category_label: (used, latest) =>
    sql`(${used}.source_category_label is null) = (${latest}.source_category_label is null)`,
};

/** 두 개정본의 K2 입력 열이 모두 같은가다. 번호표의 목록 읽기도 이 비교를 쓴다. */
export function inputsEqual(used: SQL, latest: SQL): SQL {
  const comparisons = Object.values(LEARNED_PICK_INPUT_COMPARISONS).map((compare) => compare(used, latest));
  return sql`(${sql.join(comparisons, sql` and `)})`;
}

/**
 * 물은 공고마다 최신 개정본 한 줄이다. 공고마다 색인의 첫 줄만 읽는다. `distinct on`으로 쓰면 planner가 개정본 수만큼 줄이 나온다고 보아, 이 CTE에 붙는 개정본
 * 비교와 코드 읽기까지 그만큼 되풀이한다고 셈한다.
 */
export function latestRevisionCte(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    latest_revision as materialized (
      select latest.*
        from (select distinct entry.auction_attempt_id from unnest(${bigintArrayLiteral(auctionAttemptIds)}::bigint[]) as entry(auction_attempt_id)) asked
       cross join lateral (
         select revision.* from core.auction_revision revision
          where revision.auction_attempt_id = asked.auction_attempt_id
          order by ${latestRevisionOrder("revision")} limit 1
       ) latest
    )`;
}

export type LearnedPickValueRow = Readonly<{
  supplier_party_id: string;
  auction_attempt_id: string;
  value_build_id: string | null;
  value_computed_at: string | null;
  multiple_ten_thousandths: number | null;
  memory_round_count: number | null;
  model_build_id: string | null;
  model_sha256: string | null;
  trained_by: string | null;
  calc_version: string | null;
  award_month: string | null;
  train_from_month: string | null;
  train_to_month: string | null;
  validation_month: string | null;
  validation_b0_ratio: string | null;
  inputs_same: boolean | null;
  model_available: boolean;
}>;

/**
 * (물은 업체, 물은 공고)마다 한 줄이다. 업체 묶음을 한 문장으로 묻는다 — 업체마다 따로 물으면 넣을 공고 한 요청의 문장 수가 계정의 업체
 * 수에 비례해 는다(#1046). 최신 개정본은 업체와 무관해 한 번만 고른다. 최신 개정본은 관측 번호 순이다(ADR 0065). 값 줄이 쓴 개정본이 최신 개정본과 같으면 비교 없이 같다.
 * 개찰 달 모형 유무는 그 달 모형 build가 활성이거나 대체된 적이 있는지로 본다 — 활성화되지 못한 build는 쓰인 적 없는 모형이다.
 */
export function learnedPickValuesQuery(input: {
  readonly supplierPartyIds: readonly bigint[];
  readonly auctionAttemptIds: readonly bigint[];
}): SQL {
  const used = sql.raw("used");
  const latest = sql.raw("latest");
  return sql`
    with ${latestRevisionCte(input.auctionAttemptIds)},
    firm as (
      select distinct firm.supplier_party_id
        from unnest(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[]) as firm(supplier_party_id)
    ),
    value_build as (
      select build.build_id, build.computed_at
        from mart.build build
       where build.mart_name = ${LEARNED_PICK_VALUE_MART} and build.status = 'active'
    )
    select firm.supplier_party_id::text as supplier_party_id,
           latest.auction_attempt_id::text as auction_attempt_id,
           value_build.build_id::text as value_build_id,
           to_char(value_build.computed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as value_computed_at,
           value.multiple_ten_thousandths,
           value.memory_round_count,
           value.model_build_id::text as model_build_id,
           model.model_sha256::text as model_sha256,
           model.trained_by,
           model_build.calc_version,
           to_char(model.award_month_kst, 'YYYY-MM') as award_month,
           to_char(model.train_from_month_kst, 'YYYY-MM') as train_from_month,
           to_char(model.train_to_month_kst, 'YYYY-MM') as train_to_month,
           to_char(model.validation_month_kst, 'YYYY-MM') as validation_month,
           model.validation_b0_ratio::text as validation_b0_ratio,
           case
             when value.auction_attempt_id is null then null
             when used.auction_revision_id is null then false
             when used.auction_revision_id = latest.auction_revision_id then true
             else ${inputsEqual(used, latest)}
           end as inputs_same,
           exists (
             select 1 from mart.build usable where usable.mart_name = ${LEARNED_PICK_MODEL_MART} and usable.status = 'active'
           ) as model_available
      from latest_revision latest
     cross join firm
      left join value_build on true
      left join mart.learned_pick_value value
        on value.build_id = value_build.build_id
       and value.supplier_party_id = firm.supplier_party_id
       and value.auction_attempt_id = latest.auction_attempt_id
      left join mart.learned_pick_model model on model.build_id = value.model_build_id
      left join mart.build model_build on model_build.build_id = value.model_build_id
      left join core.auction_revision used on used.auction_revision_id = value.auction_revision_id
     order by firm.supplier_party_id, latest.auction_attempt_id
  `;
}

export type LearnedPickValueBuildRow = Readonly<{ build_id: string; computed_at: string }>;

/** 물을 공고가 없을 때도 머리에 값 build 계산 시각을 싣기 위한 조회다. */
export function activeLearnedPickValueBuildQuery(): SQL {
  return sql`
    select build.build_id::text as build_id,
           to_char(build.computed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as computed_at
      from mart.build build
     where build.mart_name = ${LEARNED_PICK_VALUE_MART} and build.status = 'active'
  `;
}
