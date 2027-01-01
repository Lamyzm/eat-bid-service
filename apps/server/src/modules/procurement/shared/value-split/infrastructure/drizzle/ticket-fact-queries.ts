/**
 * @module 책임: 새 번호를 정할 재료(업체마다의 K2 값 목록, 공고의 올라온 시각·참가제한지역·품목, 업체의 지난 투찰)를 읽는 SQL을 소유한다
 * (ADR 0148 결정 1·2·5). 이미 번호가 모두 있는 요청은 이 조회를 하지 않는다.
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { KST_TIME_ZONE } from "../../../../domain/kst-month";
import { activeMartBuildId } from "../../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE } from "../../../../infrastructure/drizzle/eligibility-area-sql";
import { inputsEqual, LEARNED_PICK_VALUE_MART } from "../../../../infrastructure/drizzle/learned-pick-queries";
import { itemAtomCte, OPEN_AUCTION_SNAPSHOT } from "../../../../infrastructure/drizzle/open-auction-queries";
import { rowsAsJson, seatAccountsQuery, UTC_INSTANT_FORMAT, type SeatAccountRow } from "./ticket-queries";

function latestRevisionCte(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    latest_revision as materialized (
      select distinct on (revision.auction_attempt_id) revision.*
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    )`;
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
  calculable: boolean;
}>;

/**
 * (물은 공고, 물은 업체)마다 한 줄이다. 값 줄·업체 결과·build를 한 문장으로 읽는 까닭은 값 build가 문장 사이에 바뀔 수 있어서다. 입력 비교는 업체와 상관없어
 * (공고, 값이 쓴 개정본) 짝마다 한 번만 한다. 업체마다 비교하면 사업장 수만큼 되풀이한다. 계산 시각은 줄을 옮겨 담은 활성 build가 아니라 그 줄을 실제로
 * 계산한 build의 것이다. `calculable`은 값 작업이 마감이나 개찰 시각이 없는 공고를 계산하지 않아서 둔다(`learned_pick/reader.py`). 그런 공고의 목록은
 * 기다려도 생기지 않는다.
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
           checked.inputs_same,
           latest.deadline_at is not null and latest.opened_at is not null as calculable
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
  area_codes: readonly string[];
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
      select latest.auction_attempt_id, latest.announced_at,
             array(select area.code_value_id from core.auction_revision_code_value area
                    where area.auction_revision_id = latest.auction_revision_id and area.role = ${ELIGIBILITY_AREA_ROLE}) as area_ids,
             array(select item.code_value_id from core.auction_revision_code_value item
                    where item.auction_revision_id = latest.auction_revision_id and item.role = 'item'
                      and item.code_value_id in (select item_atom.code_value_id from item_atom)) as item_ids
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
           to_json(array(select area.code from core.code_value area where area.code_value_id = any(notice.area_ids))) as area_codes,
           to_json(notice.item_ids::text[]) as item_ids
      from notice`;
}

export type TicketOpeningsRow = Readonly<{ notices: readonly TicketNoticeRow[]; accounts: readonly SeatAccountRow[] }>;

/** 공고와 자리에 든 계정을 함께 읽는다. 어느 공고가 어느 계정에 열리는지는 둘을 모두 읽은 뒤에만 정할 수 있다. */
export function ticketOpeningsQuery(query: { readonly auctionAttemptIds: readonly bigint[]; readonly at: Temporal.Instant }): SQL {
  return sql`
    select ${rowsAsJson(ticketNoticesQuery(query.auctionAttemptIds))} as notices,
           ${rowsAsJson(seatAccountsQuery(query.at))} as accounts`;
}

export type FirmBidMonthsRow = Readonly<{
  supplier_party_id: string;
  months: readonly {
    readonly opened_month: string;
    readonly area_ids: readonly string[] | null;
    readonly item_ids: readonly string[] | null;
    readonly auction_count: number;
  }[];
}>;

/** 개정본의 코드 가운데 물은 것만 남긴 배열이다. 코드가 하나도 없으면(모르는 공고) null, 물은 것이 없으면 빈 배열이다. */
function askedCodes(asked: SQL): SQL {
  return sql`case when count(*) > 0
                  then coalesce(array_agg(code.code_value_id order by code.code_value_id) filter (where code.code_value_id = any(${asked})), '{}'::bigint[]) end`;
}

/**
 * 업체의 지난 투찰을 (개찰 달, 지역, 품목)으로 묶어 센다. 공고 하나를 여러 개정본으로 읽었어도 한 번만 센다. 공고마다 세지 않고 묶음으로 받는 까닭은 물은 공고
 * 수십 건이 저마다 다른 달·지역·품목으로 같은 기록을 다시 세기 때문이다.
 *
 * - 지역과 품목은 물은 공고들의 것만 남긴다. 업체가 넣은 지역의 짝을 모두 돌려주면 짝이 투찰 수에 가깝게 늘어 처음 읽는 요청이 몇 초 걸린다.
 * - 업체마다 따로 정렬한다. 열 곳의 한 해 기록을 한꺼번에 정렬하면 10만 줄을 넘는다(`largeSortRows`).
 * - 코드는 개정본마다 PK 앞 열로 찾고, 품목 코드인지는 코드마다 PK로 확인한다. 조인으로 붙이면 계획기가 코드 연결 표를 통째로 훑거나, 개정본마다 코드 표를
 *   처음부터 훑는 병합 조인을 고른다.
 */
export function firmBidMonthsQuery(query: {
  readonly supplierPartyIds: readonly bigint[];
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly areaIds: readonly bigint[];
  readonly itemIds: readonly bigint[];
}): SQL {
  return sql`
    with own as materialized (
      select firm.supplier_party_id, bid.auction_revision_id, to_char(bid.opened_at at time zone ${KST_TIME_ZONE}, 'YYYY-MM') as opened_month
        from unnest(${bigintArrayLiteral([...new Set(query.supplierPartyIds)])}::bigint[]) as firm(supplier_party_id)
       cross join lateral (
         select distinct on (bid.auction_attempt_id) bid.auction_revision_id, bid.opened_at
           from core.bid_submission bid
          where bid.supplier_party_id = firm.supplier_party_id
            and bid.opened_at >= ${query.openedFrom.toString()}::timestamptz
            and bid.opened_at < ${query.openedBefore.toString()}::timestamptz
          order by bid.auction_attempt_id, bid.auction_revision_id desc
       ) bid
    ), notice as materialized (
      select revision.auction_revision_id, area.ids as area_ids, item.ids as item_ids
        from (select distinct own.auction_revision_id from own) revision
       cross join lateral (
         select ${askedCodes(sql`${bigintArrayLiteral(query.areaIds)}::bigint[]`)} as ids
           from core.auction_revision_code_value code
          where code.auction_revision_id = revision.auction_revision_id and code.role = ${ELIGIBILITY_AREA_ROLE}
       ) area
       cross join lateral (
         select ${askedCodes(sql`${bigintArrayLiteral(query.itemIds)}::bigint[]`)} as ids
           from core.auction_revision_code_value code
          where code.auction_revision_id = revision.auction_revision_id and code.role = 'item'
            and cardinality(area.ids) > 0
            and (select value.code_scheme_id from core.code_value value where value.code_value_id = code.code_value_id)
                = any(array(select scheme.code_scheme_id from core.code_scheme scheme where scheme.namespace = ${CODE_SCHEME_NAMES.auctionItem}))
       ) item
    ), month as (
      select own.supplier_party_id, own.opened_month, notice.area_ids, notice.item_ids, count(*)::integer as auction_count
        from own
        join notice on notice.auction_revision_id = own.auction_revision_id
       group by own.supplier_party_id, own.opened_month, notice.area_ids, notice.item_ids
    )
    select month.supplier_party_id::text as supplier_party_id,
           json_agg(json_build_object(
             'opened_month', month.opened_month,
             'area_ids', month.area_ids::text[],
             'item_ids', month.item_ids::text[],
             'auction_count', month.auction_count)) as months
      from month
     group by month.supplier_party_id`;
}
