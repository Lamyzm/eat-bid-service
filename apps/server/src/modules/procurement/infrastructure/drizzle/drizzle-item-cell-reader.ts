/**
 * @module 책임: 공고 비교 층 port(#499)를 최신 개정본의 기준 조회, 활성 회차 요약 build에서 구매기관 하나의 개찰 기간 공고를 세는 학교 층
 * SQL, 참가제한지역·하한율·개찰 기간 공고를 품목 원자 id 집합으로 묶어 공고 수·기초금액과 참여의 가운데 값을 세는 집합 SQL로 구현한다.
 *
 * 칸 키는 품목 원자 code value id의 정렬 배열이다. 원자 글자(`육류`)로 묶지 않는다 — 글자는 표시값이다(AGENTS 2). 분위수는
 * `percentile_disc`라 보간 없이 실제 낙찰 값 하나를 고른다. 부동소수를 거치지 않으므로 같은 build에서 같은 답이 나온다.
 */
import { sql, type SQL } from "drizzle-orm";
import { bidRate, canonicalDecimal, krw, type BidRate, type Money } from "@eatbid/domain";

import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type {
  ItemCellAnchorRecord,
  ItemCellCountsRecord,
  ItemCellReader,
  ItemCellRecord,
  ItemCellTallyRecord,
  ItemCellWindow,
  ItemSetRecord,
  OrganizationCountsRecord,
  OrganizationWindow,
} from "../../application/item-cell-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { itemAtomCte } from "./open-auction-queries";
import { observedLabel } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

const ACTIVE_BUILD = activeMartBuildId(ORG_ROUND_SUMMARY);
/** core가 공고 품목 원자를 싣는 role이다. 요약 다리표와 같은 `eatbid:auction-item` 체계다. */
const ITEM_ROLE = "item";
/** 학교 층의 기관은 구매기관 역할이다. 공고 상세 머리의 기관과 같은 role이다. */
const PURCHASER_ROLE = "purchaser";
const MONEY_SCALE = 2;
const BID_RATE_SCALE = 3;

type AtomJson = Readonly<{ id: string; code: string }>;
type AreaJson = Readonly<{ code_value_id: string; code: string; scheme: string; label: string | null }>;

type AnchorRow = Readonly<{
  floor_rate: string | null;
  organization_id: string | null;
  opened_at: PostgresTimestamp | null;
  core_label: string | null;
  in_mart: boolean;
  mart_label: string | null;
  mart_atoms: readonly AtomJson[] | null;
  core_atoms: readonly AtomJson[] | null;
  areas: readonly AreaJson[] | null;
}>;

type TallyRow = Readonly<{
  is_total: boolean;
  cell_kind: "items" | "no-item-restriction" | "unknown" | null;
  item_ids: readonly string[] | null;
  atoms: readonly string[] | null;
  round_count: number | string;
  median_base_amount: string | null;
  median_bidder_count: number | string | null;
}>;

type OrganizationRow = Pick<TallyRow, "round_count" | "median_base_amount" | "median_bidder_count"> & Readonly<{
  prior_round_count: number | string;
}>;

/**
 * 공고의 기준을 최신 개정본에서 읽는다. 품목은 칸과 같은 활성 build의 다리표를 먼저 본다 — 같은 원자 규칙으로 읽어야 "이 공고 칸"이
 * 칸 목록의 한 줄과 맞는다. 요약에 아직 없는 새 공고(마지막 build 뒤 공고)만 core 품목 코드로 물러선다.
 */
export function itemCellAnchorQuery(auctionAttemptId: bigint): SQL {
  const id = sql`${auctionAttemptId.toString()}::bigint`;
  return sql`
    with ${eligibilityAreaCodeCte()}, ${itemAtomCte()}, latest as (
      select revision.auction_revision_id, revision.floor_rate, revision.opened_at, revision.source_category_label
        from core.auction_revision revision
       where revision.auction_attempt_id = ${id}
       order by ${latestRevisionOrder("revision")}
       limit 1
    ), summary as (
      select summary.item_label
        from mart.org_round_summary summary
       where summary.build_id = ${ACTIVE_BUILD}
         and summary.auction_attempt_id = ${id}
    )
    select latest.floor_rate::text as floor_rate, latest.opened_at, latest.source_category_label as core_label,
           (select min(purchaser.organization_id)::text
              from core.auction_organization purchaser
             where purchaser.auction_revision_id = latest.auction_revision_id
               and purchaser.role = ${PURCHASER_ROLE}) as organization_id,
           exists (select 1 from summary) as in_mart,
           (select summary.item_label from summary) as mart_label,
           (select json_agg(json_build_object('id', atom.code_value_id::text, 'code', atom.code) order by atom.code_value_id)
              from mart.org_round_summary_item bridge
              join item_atom atom on atom.code_value_id = bridge.item_code_value_id
             where bridge.build_id = ${ACTIVE_BUILD}
               and bridge.auction_attempt_id = ${id}) as mart_atoms,
           (select json_agg(json_build_object('id', atom.code_value_id::text, 'code', atom.code) order by atom.code_value_id)
              from core.auction_revision_code_value link
              join item_atom atom on atom.code_value_id = link.code_value_id
             where link.auction_revision_id = latest.auction_revision_id
               and link.role = ${ITEM_ROLE}) as core_atoms,
           (select json_agg(json_build_object(
                     'code_value_id', code.code_value_id::text, 'code', code.code, 'scheme', code.scheme, 'label', code.label)
                     order by code.code)
              from core.auction_revision_code_value link
              join eligibility_area_code code on code.code_value_id = link.code_value_id
             where link.auction_revision_id = latest.auction_revision_id
               and link.role = ${ELIGIBILITY_AREA_ROLE}) as areas
      from latest
  `;
}

/**
 * 칸마다 한 줄과 지역 전체 한 줄을 한 번의 스캔으로 센다(`grouping sets`). 따로 세면 칸 합과 지역 전체가 서로 다른 스냅샷을 볼 수 있다.
 * 참가제한지역은 고른 코드가 붙은 공고만이다 — 시도 `전체` 코드로 넓히지 않는다(AGENTS 6, 지역 분석과 같은 규칙).
 */
export function itemCellTallyQuery(window: ItemCellWindow): SQL {
  return sql`
    with ${itemAtomCte()}, rounds as materialized (
      select summary.base_amount, summary.list_count, summary.item_label,
             (select array_agg(bridge.item_code_value_id order by bridge.item_code_value_id)
                from mart.org_round_summary_item bridge
                join item_atom atom on atom.code_value_id = bridge.item_code_value_id
               where bridge.build_id = summary.build_id
                 and bridge.auction_attempt_id = summary.auction_attempt_id) as item_ids
        from mart.org_round_summary summary
       where summary.build_id = ${ACTIVE_BUILD}
         and summary.quarantine_reason is null
         and summary.floor_rate = ${window.floorRate}::numeric
         and summary.opened_at >= ${window.from.toString()}::timestamptz
         and summary.opened_at < ${window.before.toString()}::timestamptz
         and exists (
           select 1 from core.auction_revision_code_value link
            where link.auction_revision_id = summary.auction_revision_id
              and link.role = ${ELIGIBILITY_AREA_ROLE}
              and link.code_value_id = ${window.areaCodeValueId.toString()}::bigint
         )
    ), classified as (
      -- 라벨이 없으면 품목 제한 없음(T11), 라벨은 있는데 원자가 없으면 모름이다. 모름을 제한 없음에 섞지 않는다(AGENTS 3).
      select rounds.base_amount, rounds.list_count, rounds.item_ids,
             case when rounds.item_ids is not null then 'items'
                  when rounds.item_label is null then 'no-item-restriction'
                  else 'unknown' end as cell_kind
        from rounds
    )
    select grouping(classified.cell_kind, classified.item_ids) = 3 as is_total,
           classified.cell_kind, classified.item_ids::text[] as item_ids,
           (select array_agg(atom.code order by atom.code_value_id)
              from item_atom atom where atom.code_value_id = any(classified.item_ids)) as atoms,
           count(*)::integer as round_count,
           (percentile_disc(0.5) within group (order by classified.base_amount))::text as median_base_amount,
           percentile_disc(0.5) within group (order by classified.list_count) as median_bidder_count
      from classified
     group by grouping sets ((classified.cell_kind, classified.item_ids), ())
  `;
}

/**
 * 구매기관 하나가 낸 개찰 공고를 센다. 지역·하한율·품목으로 거르지 않는다 — 학교 층은 그 학교의 공고 전부다. 기관 유형이나 금액 규모로
 * 닮은 학교를 묶지 않는다(AGENTS 5). 창 안 집계와 "이 공고보다 먼저 개찰한 공고 수"를 한 스캔의 `filter`로 함께 센다.
 * 앞선 공고 수는 격리된 회차도 센다 — 값을 읽지 못했어도 그 학교가 낸 공고이므로, 빼면 첫 공고가 아닌 학교를 첫 공고라 부른다(AGENTS 3).
 */
export function organizationTallyQuery(window: OrganizationWindow): SQL {
  const from = sql`${window.from.toString()}::timestamptz`;
  const before = sql`${window.before.toString()}::timestamptz`;
  const earlierThan = sql`${window.earlierThan.toString()}::timestamptz`;
  const inWindow = sql`summary.quarantine_reason is null and summary.opened_at >= ${from} and summary.opened_at < ${before}`;
  return sql`
    select (count(*) filter (where ${inWindow}))::integer as round_count,
           (percentile_disc(0.5) within group (order by summary.base_amount) filter (where ${inWindow}))::text as median_base_amount,
           percentile_disc(0.5) within group (order by summary.list_count) filter (where ${inWindow}) as median_bidder_count,
           (count(*) filter (where summary.opened_at < ${earlierThan}))::integer as prior_round_count
      from mart.org_round_summary summary
     where summary.build_id = ${ACTIVE_BUILD}
       and summary.organization_id = ${window.organizationId.toString()}::bigint
       and summary.opened_at < greatest(${before}, ${earlierThan})
  `;
}

function rowsOf<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as readonly Row[] : [];
}

function moneyOf(text: string | null): Money | null {
  return text === null ? null : krw(canonicalDecimal(text, MONEY_SCALE));
}

function countOf(value: number | string | null): number | null {
  return value === null ? null : Number(value);
}

function itemSetOf(atoms: readonly AtomJson[] | null, label: string | null): ItemSetRecord | null {
  if (atoms !== null && atoms.length > 0) {
    return { kind: "items", codeValueIds: atoms.map((atom) => BigInt(atom.id)), atoms: atoms.map((atom) => atom.code) };
  }
  // 라벨이 없으면 eaT가 품목을 제한하지 않은 공고다(T11). 라벨이 있는데 원자가 없으면 모른다.
  return observedLabel(label) === null ? { kind: "no-item-restriction" } : null;
}

function areaOf(json: AreaJson): EligibilityAreaRecord {
  return { codeValueId: BigInt(json.code_value_id), code: json.code, scheme: json.scheme, label: observedLabel(json.label) };
}

function countsOf(row: Pick<TallyRow, "round_count" | "median_base_amount" | "median_bidder_count">): ItemCellCountsRecord {
  return {
    roundCount: Number(row.round_count),
    medianBaseAmount: moneyOf(row.median_base_amount),
    medianBidderCount: countOf(row.median_bidder_count),
  };
}

const EMPTY_COUNTS: ItemCellCountsRecord = {
  roundCount: 0,
  medianBaseAmount: null,
  medianBidderCount: null,
};

/** 집계 줄을 칸·지역 전체·모름으로 가른다. 공고가 하나도 없으면 `grouping sets`의 빈 묶음 줄만 온다. */
export function itemCellTallyOf(rows: readonly TallyRow[]): ItemCellTallyRecord {
  const cells: ItemCellRecord[] = [];
  let total = EMPTY_COUNTS;
  let unknownItemRoundCount = 0;
  for (const row of rows) {
    if (row.is_total) total = countsOf(row);
    else if (row.cell_kind === "unknown") unknownItemRoundCount += Number(row.round_count);
    else if (row.cell_kind === "no-item-restriction") cells.push({ items: { kind: "no-item-restriction" }, ...countsOf(row) });
    else if (row.cell_kind === "items" && row.item_ids !== null && row.atoms !== null) {
      cells.push({
        items: { kind: "items", codeValueIds: row.item_ids.map((id) => BigInt(id)), atoms: row.atoms },
        ...countsOf(row),
      });
    }
  }
  return { cells, total, unknownItemRoundCount };
}

// @plan-waiver seq-scan mart.org_round_summary owner=#375 reason="활성 build 하나가 요약 전부라 참가제한지역·기간으로 걸러도 표 대부분을 읽는다" moveTrigger="운영 평균 3초 초과 또는 요약 행 500만 초과면 요약 색인이나 월별 요약을 더함"
export class DrizzleItemCellReader implements ItemCellReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  activeLineage(): Promise<MartBuildLineage | null> {
    return readActiveMartBuildLineage(this.database, ORG_ROUND_SUMMARY);
  }

  async findAnchor(auctionAttemptId: bigint): Promise<ItemCellAnchorRecord | null> {
    const [row] = rowsOf<AnchorRow>(await this.database.execute(itemCellAnchorQuery(auctionAttemptId)));
    if (row === undefined) return null;
    const floorRate: BidRate | null = row.floor_rate === null ? null : bidRate(canonicalDecimal(row.floor_rate, BID_RATE_SCALE));
    return {
      floorRate,
      organizationId: row.organization_id === null ? null : BigInt(row.organization_id),
      openedAt: row.opened_at === null ? null : postgresInstant(row.opened_at),
      areas: (row.areas ?? []).map(areaOf),
      items: row.in_mart ? itemSetOf(row.mart_atoms, row.mart_label) : itemSetOf(row.core_atoms, row.core_label),
    };
  }

  async tally(window: ItemCellWindow): Promise<ItemCellTallyRecord> {
    return itemCellTallyOf(rowsOf<TallyRow>(await this.database.execute(itemCellTallyQuery(window))));
  }

  async tallyOrganization(window: OrganizationWindow): Promise<OrganizationCountsRecord> {
    const [row] = rowsOf<OrganizationRow>(await this.database.execute(organizationTallyQuery(window)));
    if (row === undefined) return { ...EMPTY_COUNTS, priorRoundCount: 0 };
    return { ...countsOf(row), priorRoundCount: Number(row.prior_round_count) };
  }
}

