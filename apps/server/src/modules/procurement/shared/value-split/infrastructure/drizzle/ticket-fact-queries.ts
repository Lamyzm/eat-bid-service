/**
 * @module 책임: 새 번호를 정할 재료(업체마다의 K2 값 목록, 공고의 올라온 시각·참가제한지역·품목, 업체의 지난 투찰)를 읽는 SQL을 소유한다
 * (ADR 0148 결정 1·2·5). 이미 번호가 모두 있는 요청은 이 조회를 하지 않는다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { KST_TIME_ZONE } from "../../../../domain/kst-month";
import { activeMartBuildId } from "../../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE } from "../../../../infrastructure/drizzle/eligibility-area-sql";
import { inputsEqual, LEARNED_PICK_VALUE_MART } from "../../../../infrastructure/drizzle/learned-pick-queries";
import { itemAtomCte, OPEN_AUCTION_SNAPSHOT } from "../../../../infrastructure/drizzle/open-auction-queries";
import { UTC_INSTANT_FORMAT } from "./drizzle-number-group-reader";

function latestRevisionCte(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    latest_revision as materialized (
      select distinct on (revision.auction_attempt_id) revision.*
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )`;
}

/** 개정본 하나의 지역과 품목이다. 배열 하위 조회라 개정본마다 PK 앞 열로 찾는다. 순서를 정해 두어 같은 집합은 같은 배열이다. */
function codeArraysOf(revision: SQL): SQL {
  return sql`
             array(select area.code_value_id from core.auction_revision_code_value area
                    where area.auction_revision_id = ${revision} and area.role = ${ELIGIBILITY_AREA_ROLE}
                    order by area.code_value_id) as area_ids,
             array(select item.code_value_id from core.auction_revision_code_value item
                    where item.auction_revision_id = ${revision} and item.role = 'item'
                      and item.code_value_id in (select item_atom.code_value_id from item_atom)
                    order by item.code_value_id) as item_ids`;
}

export type TicketListRow = Readonly<{
  auction_attempt_id: string;
  supplier_party_id: string;
  outcome: "computed" | "below-memory-minimum" | null;
  multiple_ten_thousandths: number | null;
  ticket_multiples: readonly number[] | null;
  memory_round_count: number | null;
  model_sha256: string | null;
  train_from_month: string | null;
  train_to_month: string | null;
  computed_at: string | null;
  inputs_same: boolean | null;
}>;

/**
 * (물은 공고, 물은 업체)마다 한 줄이다. 값 줄·업체 결과·build를 한 문장으로 읽는 까닭은 값 build가 문장 사이에 바뀔 수 있어서다. 입력 비교는 업체와 상관없어
 * (공고, 값이 쓴 개정본) 짝마다 한 번만 한다. 업체마다 비교하면 사업장 수만큼 되풀이한다. 계산 시각은 줄을 옮겨 담은 활성 build가 아니라 그 줄을 실제로
 * 계산한 build의 것이다.
 */
export function ticketListsQuery(query: { readonly auctionAttemptIds: readonly bigint[]; readonly supplierPartyIds: readonly bigint[] }): SQL {
  const used = sql.raw("used");
  const latest = sql.raw("latest");
  return sql`
    with ${latestRevisionCte(query.auctionAttemptIds)},
    firm as (
      select distinct entry.supplier_party_id
        from unnest(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[]) as entry(supplier_party_id)
    ), value_build as materialized (
      select build.build_id from mart.build build where build.mart_name = ${LEARNED_PICK_VALUE_MART} and build.status = 'active'
    ), value as materialized (
      select value.*
        from value_build
        join mart.learned_pick_value value on value.build_id = value_build.build_id
         and value.supplier_party_id in (select firm.supplier_party_id from firm)
         and value.auction_attempt_id in (select latest_revision.auction_attempt_id from latest_revision)
    ), checked as materialized (
      select pair.auction_attempt_id, pair.auction_revision_id,
             case
               when used.auction_revision_id is null then false
               when used.auction_revision_id = latest.auction_revision_id then true
               else ${inputsEqual(used, latest)}
             end as inputs_same
        from (select distinct value.auction_attempt_id, value.auction_revision_id from value) pair
        join latest_revision latest on latest.auction_attempt_id = pair.auction_attempt_id
        left join core.auction_revision used on used.auction_revision_id = pair.auction_revision_id
    )
    select latest.auction_attempt_id::text as auction_attempt_id,
           firm.supplier_party_id::text as supplier_party_id,
           result.outcome,
           value.multiple_ten_thousandths,
           to_json(value.ticket_multiples) as ticket_multiples,
           value.memory_round_count,
           model.model_sha256::text as model_sha256,
           to_char(model.train_from_month_kst, 'YYYY-MM') as train_from_month,
           to_char(model.train_to_month_kst, 'YYYY-MM') as train_to_month,
           to_char(computed.computed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as computed_at,
           checked.inputs_same
      from latest_revision latest
     cross join firm
      left join value_build on true
      left join mart.learned_pick_value_firm result
        on result.build_id = value_build.build_id and result.supplier_party_id = firm.supplier_party_id
      left join value on value.supplier_party_id = firm.supplier_party_id and value.auction_attempt_id = latest.auction_attempt_id
      left join checked on checked.auction_attempt_id = value.auction_attempt_id and checked.auction_revision_id = value.auction_revision_id
      left join mart.learned_pick_model model on model.build_id = value.model_build_id
      left join mart.build computed on computed.build_id = coalesce(value.computed_in_build_id, value.build_id)
     order by latest.auction_attempt_id, firm.supplier_party_id`;
}

export type TicketNoticeRow = Readonly<{
  auction_attempt_id: string;
  posted_at: string | null;
  area_ids: readonly string[];
  item_ids: readonly string[];
}>;

/**
 * 공고가 올라온 시각은 원천의 게시 시각, 없으면 화면에 처음 보인 시각, 그것도 없으면 공고일이다. 뒤의 둘은 게시 시각을 읽지 않던 해석만 있는 공고에만 쓴다.
 * 게시 시각은 개정본 가운데 가장 이른 것이다. 정정 공고의 시각을 쓰면 그 사이에 등록한 사업장이 앞에 들어온 것으로 바뀐다.
 */
export function ticketNoticesQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with ${itemAtomCte()},
    ${latestRevisionCte(auctionAttemptIds)},
    notice as materialized (
      select latest.auction_attempt_id, latest.announced_at, ${codeArraysOf(sql`latest.auction_revision_id`)}
        from latest_revision latest
    )
    select notice.auction_attempt_id::text as auction_attempt_id,
           to_char(coalesce(
             (select min(revision.posted_at) from core.auction_revision revision where revision.auction_attempt_id = notice.auction_attempt_id),
             (select min(snapshot.first_visible_at) from mart.open_auction_snapshot snapshot
               where snapshot.auction_attempt_id = notice.auction_attempt_id
                 and snapshot.build_id = ${activeMartBuildId(OPEN_AUCTION_SNAPSHOT)}),
             notice.announced_at
           ) at time zone 'utc', ${UTC_INSTANT_FORMAT}) as posted_at,
           to_json(notice.area_ids::text[]) as area_ids,
           to_json(notice.item_ids::text[]) as item_ids
      from notice`;
}

export type FirmBidMonthRow = Readonly<{
  supplier_party_id: string;
  opened_month: string;
  area_ids: readonly string[];
  item_ids: readonly string[];
  auction_count: number;
}>;

/**
 * 업체의 지난 투찰을 (개찰 달, 지역, 품목)으로 묶어 센다. 공고 하나를 여러 개정본으로 읽었어도 한 번만 센다. 공고마다 세지 않고 묶음으로 받는 까닭은 물은 공고
 * 수십 건이 저마다 다른 달·지역·품목으로 같은 기록을 다시 세기 때문이다.
 */
export function firmBidMonthsQuery(query: {
  readonly supplierPartyIds: readonly bigint[];
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}): SQL {
  return sql`
    with ${itemAtomCte()},
    own as materialized (
      select distinct on (bid.supplier_party_id, bid.auction_attempt_id)
             bid.supplier_party_id, bid.auction_attempt_id, bid.auction_revision_id,
             to_char(bid.opened_at at time zone ${KST_TIME_ZONE}, 'YYYY-MM') as opened_month
        from core.bid_submission bid
       where bid.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
         and bid.opened_at >= ${query.openedFrom.toString()}::timestamptz
         and bid.opened_at < ${query.openedBefore.toString()}::timestamptz
       order by bid.supplier_party_id, bid.auction_attempt_id, bid.auction_revision_id desc
    ), notice as materialized (
      select revision.auction_revision_id, ${codeArraysOf(sql`revision.auction_revision_id`)}
        from (select distinct own.auction_revision_id from own) revision
    )
    select own.supplier_party_id::text as supplier_party_id, own.opened_month,
           to_json(notice.area_ids::text[]) as area_ids, to_json(notice.item_ids::text[]) as item_ids,
           count(*)::integer as auction_count
      from own
      join notice on notice.auction_revision_id = own.auction_revision_id
     group by own.supplier_party_id, own.opened_month, notice.area_ids, notice.item_ids`;
}
