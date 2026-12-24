/**
 * @module 책임: 계정 단위 공고 장부 port를 업체들의 명단 투찰·확장 관측 투찰에서 출발하는 회차 요약 집합 SQL과 두 회차 요약 build 비교 SQL로
 * 구현한다.
 *
 * 회차 사실은 사업장별 장부와 같은 `ledgerRoundsCte`가 센다. 업체가 여럿이라 회차가 수백이므로 단독입찰 처리 방법은 회차마다 lateral이 아니라
 * `latestSoloBidCte`로 한 번에 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type {
  LedgerMonthKeyRecord,
  LedgerRowKey,
  MyAuctionLedgerReader,
  MyLedgerArrivals,
  MyLedgerParties,
  ObservedLedgerRoundRecord,
} from "../../application/my-auction-ledger-reader";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import {
  factOf,
  latestSoloBidCte,
  ledgerRoundsCte,
  roundFactOf,
  rowsOf,
  usableRate,
  windowPredicate,
  type FactRow,
} from "./drizzle-auction-ledger-reader";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { bigintValue, moneyValue } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

const ids = (values: readonly bigint[]): SQL => sql`${bigintArrayLiteral(values)}::bigint[]`;
/** 고른 공고만 읽는 조건이다. 낙찰 업체 순위의 `고른 업체의 낙찰 공고`가 그 업체가 딴 공고만 장부 사실로 읽는다 — 구간 전체를 읽지 않는다. */
const attemptFilter = (column: SQL, attemptIds: readonly bigint[] | undefined): SQL =>
  attemptIds === undefined ? sql`` : sql`and ${column} = any(${ids(attemptIds)})`;

const soloJoin = sql`left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = summary.auction_attempt_id`;

/** 회차 사실 칸이다. 업체 칸 없이 회차만 싣는 확장 관측 줄과 명단 줄이 같은 목록을 쓴다. */
const roundColumns = sql`
  rounds.auction_attempt_id, rounds.opened_at, rounds.organization_id, rounds.organization_label,
  rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
  -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 모름으로 읽는다.
  nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
  rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
  rounds.lowest_valid_rate::text as lowest_valid_rate,
  rounds.valid_supplier_count, rounds.solo_bid_code,
  rounds.award_supplier_party_id, rounds.award_rate::text as award_rate,
  rounds.winner_party_id, rounds.winner_label, rounds.item_label`;

// @plan-waiver large-result owner=#1363 reason="계정의 사업장이 구간 안에 넣은 (공고, 업체) 줄을 모두 받아 장부 규칙이 서버에서 결과를 판정한다. planner는 거르기 전 투찰 수로 예상한다" moveTrigger="한 계정의 한 해 줄이 실제로 5만을 넘거나 운영 평균 3초를 넘으면 판정을 mart로 옮김(docs/operations/read-plan-check.md)"
/**
 * 업체들의 투찰(업체·개찰 시각 색인)에서 출발해 회차 요약이 고른 revision에 붙인다. 투찰이 그 요약 revision 명단에 있어야 그 업체의 공고다
 * — 사업장별 장부·복기와 같은 정의라 같은 달을 두 화면이 다르게 세지 않는다.
 */
export function rosterFactsQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow & {
  readonly supplierPartyIds: readonly bigint[];
  readonly auctionAttemptIds?: readonly bigint[];
}): SQL {
  const parties = ids(input.supplierPartyIds);
  return sql`
    with mine as materialized (
      select distinct own_bid.auction_attempt_id, own_bid.auction_revision_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${parties})
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
         ${attemptFilter(sql`own_bid.auction_attempt_id`, input.auctionAttemptIds)}
    ), ${latestSoloBidCte(sql`select auction_attempt_id from mine`)},
    ${ledgerRoundsCte(
      sql`mine cross join ${rounds.at(sql`mine.auction_attempt_id`, (round) => sql`${round}.auction_revision_id = mine.auction_revision_id`)} summary`,
      input,
      soloJoin,
      true,
    )}
    select ${roundColumns}, own.supplier_party_id, own.bid_count as own_bid_count,
           own.lowest_rate::text as own_lowest_rate, own.lowest_valid_rate::text as own_lowest_valid_rate
      from rounds
      -- 회차마다 그 명단을 한 번 훑어 업체로 묶는다. 먼저 전부 묶어 두고 붙이면 planner가 CTE인 rounds를 한 줄로 보고 회차마다 묶음을 처음부터
      -- 다시 세어, 줄 수의 제곱으로 느려진다(하루 4,452줄에서 3.4초, #1293).
      cross join lateral (
        select bid.supplier_party_id, count(*)::integer as bid_count,
               min(bid.bid_rate) filter (where ${usableRate(sql`bid`)}) as lowest_rate,
               min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= rounds.floor_rate) as lowest_valid_rate
          from core.bid_submission bid
         where bid.auction_revision_id = rounds.auction_revision_id
           and bid.opened_at = rounds.opened_at
           and bid.supplier_party_id = any(${parties})
         group by bid.supplier_party_id
      ) own
     order by rounds.opened_at, rounds.auction_attempt_id, own.supplier_party_id
  `;
}

/**
 * 확장이 사업장의 eaT 투찰 금액을 관측한 회차다. 금액이 없는 관측(아직 안 넣음)은 넣은 공고가 아니다. 요약 revision은 회차의 최신이라 명단이
 * 아직 없으면 `roster_observed`가 거짓이다 — 결과 화면의 `명단 대기`다.
 */
export function observedRoundsQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow & {
  readonly registeredBusinessIds: readonly bigint[];
  readonly withListedBidCount?: boolean;
  readonly auctionAttemptIds?: readonly bigint[];
}): SQL {
  // 스냅숏은 마감 전 공고만 싣는다 — 가장 나중 관측이 곧 마감 전 마지막 관측이다. 색인 (공고, 관측 시각 내림)을 타고 회차마다 한 줄만 본다.
  const listed = input.withListedBidCount === true
    ? sql`
      left join lateral (
        select snapshot.bid_count, snapshot.observed_at
          from mart.open_auction_snapshot snapshot
         where snapshot.auction_attempt_id = rounds.auction_attempt_id
           and snapshot.bid_count is not null
         order by snapshot.observed_at desc
         limit 1
      ) listed on true`
    : sql``;
  const listedColumns = input.withListedBidCount === true
    ? sql`listed.bid_count as listed_bid_count, listed.observed_at as listed_observed_at`
    : sql`null::integer as listed_bid_count, null::timestamptz as listed_observed_at`;
  return sql`
    with observed as materialized (
      -- 같은 (사업장, 공고) 관측이 여럿이면 가장 나중 관측의 넣은 금액이다 — 사장님이 금액을 고쳐 다시 넣었으면 고친 금액이 남는다.
      select distinct on (observation.registered_business_id, observation.auction_attempt_id)
             observation.registered_business_id, observation.auction_attempt_id, observation.submitted_amount
        from app.business_eat_observation observation
       where observation.registered_business_id = any(${ids(input.registeredBusinessIds)})
         and observation.submitted_amount is not null
         ${attemptFilter(sql`observation.auction_attempt_id`, input.auctionAttemptIds)}
       order by observation.registered_business_id, observation.auction_attempt_id, observation.last_observed_at desc
    ), selected as materialized (
      select distinct auction_attempt_id from observed
    ), ${latestSoloBidCte(sql`select auction_attempt_id from selected`)},
    ${ledgerRoundsCte(
      sql`selected cross join ${rounds.at(sql`selected.auction_attempt_id`)} summary`,
      input,
      soloJoin,
      true,
    )}
    select ${roundColumns}, observed.registered_business_id, observed.submitted_amount::text as submitted_amount, ${listedColumns},
           0 as own_bid_count, null::text as own_lowest_rate, null::text as own_lowest_valid_rate
      from rounds
      join observed on observed.auction_attempt_id = rounds.auction_attempt_id
      ${listed}
     order by rounds.opened_at, rounds.auction_attempt_id, observed.registered_business_id
  `;
}

/** 달 칩 열쇠다. 회차 사실을 세지 않고 위 두 읽기의 회차 선택 규칙(요약 revision 명단·격리·개찰 시각)만 같게 건다. */
export function monthKeysQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow & MyLedgerParties): SQL {
  const summaryRule = sql`summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, input)}`;
  return sql`
    select distinct 'roster' as source, summary.auction_attempt_id, own_bid.supplier_party_id, null::bigint as registered_business_id,
           to_char(summary.opened_at at time zone 'Asia/Seoul', 'YYYY-MM') as month
      from core.bid_submission own_bid
      cross join ${rounds.at(sql`own_bid.auction_attempt_id`, (round) => sql`${round}.auction_revision_id = own_bid.auction_revision_id`)} summary
     where own_bid.supplier_party_id = any(${ids(input.supplierPartyIds)})
       and ${windowPredicate(sql`own_bid.opened_at`, input)}
       -- 회차 사실 읽기는 명단을 요약 개찰 시각 등호로 붙인다. 열쇠도 같은 줄만 센다.
       and own_bid.opened_at = summary.opened_at
       and ${summaryRule}
    union
    select 'observation', summary.auction_attempt_id, null::bigint, observation.registered_business_id,
           to_char(summary.opened_at at time zone 'Asia/Seoul', 'YYYY-MM')
      from app.business_eat_observation observation
      cross join ${rounds.at(sql`observation.auction_attempt_id`)} summary
     where observation.registered_business_id = any(${ids(input.registeredBusinessIds)})
       and observation.submitted_amount is not null
       and ${summaryRule}
  `;
}

/**
 * 보낸 build를 비교할 수 있는지다. 회차 요약 build이고, 활성이거나 물러났으며, 행이 남아 있어야 한다 — 회수는 원장 줄을 남기고 행만 지우므로
 * 원장 상태만 보면 지워진 build와 비교해 모든 줄을 바뀐 것으로 낸다.
 */
export function changedBuildQuery(sinceBuildId: bigint): SQL {
  return sql`
    select ${activeMartBuildId(ORG_ROUND_SUMMARY)} as active_build_id,
           exists (
             select 1 from mart.build since
              where since.build_id = ${sinceBuildId}::bigint
                and since.mart_name = ${ORG_ROUND_SUMMARY}
                and since.status in ('active', 'superseded')
                -- PK 순서로 한 줄만 본다. EXISTS로 쓰면 planner가 안의 order by·limit을 지우고, 활성 build 하나가 표 대부분이라며 순차
                -- 훑기를 골라 활성 행이 heap 뒤쪽이면 앞의 옛 build 행을 다 지난다. 스칼라 부분질의는 순서와 limit을 지켜 PK 한 칸만 읽는다.
                -- 30초마다 부르는 폴링이라 그 값이 계정 수만큼 곱해진다(#1010, ADR 0125).
                and (select kept.build_id from mart.org_round_summary kept
                      where kept.build_id = since.build_id
                      order by kept.build_id, kept.auction_attempt_id limit 1) is not null
           ) as since_present
  `;
}

/**
 * 장부 줄의 회차 상태가 두 build 사이에 바뀐 열쇠다. 결과 탭은 새 줄보다 `명단 대기 → 결과`가 대부분이라 줄 존재가 아니라 회차 상태를
 * 견준다: 요약 revision(명단·낙찰 결정은 revision에 붙는다), 명단 유무, 낙찰 업체, 결과가 보인 시각. 보낸 build에 없던 회차는 새 줄이다.
 */
export function changedKeysQuery(input: AuctionLedgerWindow & MyLedgerParties & { readonly sinceBuildId: bigint; readonly limit: number }): SQL {
  return sql`
    with candidates as (
      select distinct own_bid.auction_attempt_id, own_bid.supplier_party_id, null::bigint as registered_business_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = any(${ids(input.supplierPartyIds)})
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
      union
      select observation.auction_attempt_id, null::bigint, observation.registered_business_id
        from app.business_eat_observation observation
       where observation.registered_business_id = any(${ids(input.registeredBusinessIds)})
         and observation.submitted_amount is not null
    )
    select candidates.auction_attempt_id, candidates.supplier_party_id, candidates.registered_business_id,
           current.result_visible_at
      from candidates
      join mart.org_round_summary current
        on current.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
       and current.auction_attempt_id = candidates.auction_attempt_id
      left join mart.org_round_summary prior
        on prior.build_id = ${input.sinceBuildId}::bigint
       and prior.auction_attempt_id = candidates.auction_attempt_id
     where current.quarantine_reason is null
       and current.opened_at is not null
       and ${windowPredicate(sql`current.opened_at`, input)}
       and (prior.auction_attempt_id is null
            or prior.auction_revision_id <> current.auction_revision_id
            or (prior.list_count is null) <> (current.list_count is null)
            or prior.winner_supplier_party_id is distinct from current.winner_supplier_party_id
            or prior.result_visible_at is distinct from current.result_visible_at)
     order by current.result_visible_at desc nulls last, candidates.auction_attempt_id desc
     limit ${input.limit + 1}
  `;
}

type ObservedRow = Omit<FactRow, "supplier_party_id"> & Readonly<{
  registered_business_id: string | bigint;
  submitted_amount: string | null;
  listed_bid_count: number | string | null;
  listed_observed_at: Parameters<typeof postgresInstant>[0];
}>;
type MonthKeyRow = Readonly<{
  source: "roster" | "observation";
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint | null;
  registered_business_id: string | bigint | null;
  month: string;
}>;
type BuildRow = Readonly<{ active_build_id: string | bigint | null; since_present: boolean }>;
type ChangedRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint | null;
  registered_business_id: string | bigint | null;
  result_visible_at: PostgresTimestamp;
}>;

function keyOf(row: Omit<MonthKeyRow, "source" | "month">): LedgerRowKey {
  const auctionAttemptId = bigintValue(row.auction_attempt_id);
  if (row.supplier_party_id !== null) return { source: "roster", auctionAttemptId, supplierPartyId: bigintValue(row.supplier_party_id) };
  if (row.registered_business_id === null) throw new TypeError("장부 열쇠에 업체도 사업장도 없다");
  return { source: "observation", auctionAttemptId, registeredBusinessId: bigintValue(row.registered_business_id) };
}

export class DrizzleMyAuctionLedgerReader implements MyAuctionLedgerReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async findRosterFacts(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds?: readonly bigint[] },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.supplierPartyIds.length === 0 || input.auctionAttemptIds?.length === 0) return [];
    return (await rowsOf<FactRow>(snapshot, rosterFactsQuery(rounds, input))).map((row) => factOf(row, true));
  }

  async findObservedRounds(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & {
      readonly registeredBusinessIds: readonly bigint[];
      readonly withListedBidCount?: boolean;
      readonly auctionAttemptIds?: readonly bigint[];
    },
  ): Promise<readonly ObservedLedgerRoundRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.registeredBusinessIds.length === 0 || input.auctionAttemptIds?.length === 0) return [];
    return (await rowsOf<ObservedRow>(snapshot, observedRoundsQuery(rounds, input))).map((row) => {
      const listedAt = postgresInstant(row.listed_observed_at);
      return {
        registeredBusinessId: bigintValue(row.registered_business_id),
        round: roundFactOf(row, true),
        submittedAmount: moneyValue(row.submitted_amount, row.currency, false),
        ...(input.withListedBidCount === true
          ? { listedBidCount: row.listed_bid_count === null || listedAt === null ? null : { count: Number(row.listed_bid_count), observedAt: listedAt } }
          : {}),
      };
    });
  }

  async listMonthKeys(snapshot: TransactionHandle, input: AuctionLedgerWindow & MyLedgerParties): Promise<readonly LedgerMonthKeyRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || (input.supplierPartyIds.length === 0 && input.registeredBusinessIds.length === 0)) return [];
    return (await rowsOf<MonthKeyRow>(snapshot, monthKeysQuery(rounds, input))).map((row) => ({ month: row.month, key: keyOf(row) }));
  }

  async listChangedKeys(
    input: AuctionLedgerWindow & MyLedgerParties & { readonly sinceBuildId: bigint; readonly limit: number },
  ): Promise<MyLedgerArrivals> {
    const buildResult = await this.database.execute(changedBuildQuery(input.sinceBuildId));
    const build = Array.isArray(buildResult) ? buildResult[0] as BuildRow | undefined : undefined;
    if (build === undefined || build.active_build_id === null || !build.since_present) return { kind: "unknown-build" };
    const throughBuildId = bigintValue(build.active_build_id);
    if (throughBuildId === input.sinceBuildId) return { kind: "rows", keys: [], throughBuildId };
    if (input.supplierPartyIds.length === 0 && input.registeredBusinessIds.length === 0) return { kind: "rows", keys: [], throughBuildId };
    // 두 문장 사이에 활성 build가 바뀌면 이번 줄은 더 새 build에서 오고 `throughBuildId`는 한 칸 앞이다. 다음 요청이 같은 줄을 한 번 더 받을
    // 뿐이고(화면이 키로 겹침을 지운다) 줄을 놓치지는 않는다.
    const rowsResult = await this.database.execute(changedKeysQuery(input));
    const rows = Array.isArray(rowsResult) ? rowsResult as ChangedRow[] : [];
    if (rows.length > input.limit) return { kind: "too-many" };
    return {
      kind: "rows",
      keys: rows.map((row) => ({ key: keyOf(row), arrivedAt: postgresInstant(row.result_visible_at) })),
      throughBuildId,
    };
  }
}
