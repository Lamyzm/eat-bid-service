/**
 * @module 책임: 오늘 수집 port를 활성 build 계보 읽기와 회차·시도·쪽 SQL 실행, JSON 행의 도메인 값 매핑으로 구현한다(05 §5.5).
 *
 * 매핑은 좁히기만 한다. 금액·비율·시각이 계약 밖이면 추측해 메우지 않고 예외로 올려 503이 되게 한다(AGENTS 3).
 */
import { AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import type { RoundSummarySource } from "../../../../platform/database/round-summary/round-summary-basis";
import { readRoundSummarySource, ROUND_SUMMARY_MART } from "../../../../platform/database/round-summary/round-summary-source";
import { identifier, instantOf, rows } from "../../../account/infrastructure/drizzle/account-sql";
import { readActiveMartBuildLineage } from "../../../procurement/infrastructure/drizzle/drizzle-mart-build-reader";
import {
  baseRelativeBidRateValue,
  bidRateValue,
  moneyValue,
  observedLabel,
} from "../../../procurement/infrastructure/drizzle/postgres-row-values";
import type {
  IntakeNoticeFacts,
  IntakeOpeningsRecord,
  IntakeResultFacts,
  IntakeTodayBuild,
  IntakeTodayCodeRecord,
  IntakeTodayItemCountsRecord,
  IntakeTodayKind,
  IntakeTodayOverviewRecord,
  IntakeTodayPage,
  IntakeTodayPageQuery,
  IntakeTodayReader,
  IntakeTodayRowRecord,
  IntakeTodayScope,
  IntakeTodaySidoRecord,
  IntakeTodayWinnersRecord,
} from "../../application/intake-today-reader";
import {
  intakeFirstOpeningDayQuery,
  intakeLastArrivalBeforeQuery,
  intakeOpeningsDayQuery,
  intakeTodayItemCountsQuery,
  intakeTodayWinnersQuery,
} from "./intake-national-sql";
import { intakeTodayOverviewQuery, intakeTodayPageQuery } from "./intake-today-sql";

export interface IntakeTodayDatabase {
  execute(query: SQL): Promise<unknown>;
  /**
   * 문장 둘을 한 스냅샷에서 읽는다(활성 build의 계보와 기준, 개찰 예정의 날짜 찾기와 그날 세기). 회차 요약 build는 활성된 뒤 바뀌지 않지만, 둘째 문장이 붙이는 개정본의 eaT
   * 상태는 그 사이 바뀔 수 있어 두 문장이 같은 시점을 보게 한다.
   */
  transaction<T>(
    work: (transaction: Pick<IntakeTodayDatabase, "execute">) => Promise<T>,
    config: { readonly isolationLevel: "repeatable read"; readonly accessMode: "read only" },
  ): Promise<T>;
}

/** 갈래가 읽는 mart다. 새 공고는 열린 공고 snapshot, 개찰 결과는 회차 요약이다. */
const MART_OF: Readonly<Record<IntakeTodayKind, string>> = {
  notices: "open_auction_snapshot",
  results: ROUND_SUMMARY_MART,
};

export type IntakeCodeJson = Readonly<{ code_value_id: string; code: string; scheme: string; label: string | null }>;

type OverviewRow = Readonly<{
  runs: readonly Readonly<{ run_id: string; reconcile: boolean; started_at: string; ended_at: string; count: number }>[];
  sidos: readonly Readonly<{ sido: IntakeCodeJson | null; shape_keys: readonly string[]; count: number }>[];
  unknown_region_count: number;
  sample_count: number;
  /** 참가제한지역 거름이 없으면 null이다. */
  eligibility: Readonly<{ area_count: number; unobserved_count: number }> | null;
}>;

/** `rowFactsJsonEntries`가 낸 공고 사실이다. */
export type IntakeFactsJson = Readonly<{
  auction_attempt_id: string;
  organization_id: string | null;
  organization_label: string | null;
  title: string | null;
  display_bid_no: string | null;
  sido: IntakeCodeJson | null;
  sigungu: IntakeCodeJson | null;
  base_amount: string | null;
  currency: string | null;
  floor_rate: string | null;
  closes_at: string | null;
  opens_at: string | null;
  opened_at: string | null;
  winner_party_id: string | null;
  winner_label: string | null;
  awarded_bid_rate: string | null;
  list_count: number | null;
  item_label: string | null;
}>;

type RowJson = IntakeFactsJson & Readonly<{ run_id: string | null; run_row_count: number; arrived_at: string }>;

type PageRow = Readonly<{ cursor_found: boolean; total: number; rows: readonly RowJson[] }>;

type SidoJson = Readonly<{ sido: IntakeCodeJson | null; shape_keys: readonly string[]; count: number }>;

type WinnersRow = Readonly<{
  results: number;
  awarded: number;
  top: readonly Readonly<{ rank: number; supplier_party_id: string; label: string | null; auction_count: number }>[];
}>;

type ItemCountsRow = Readonly<{ items: Readonly<Record<string, number>>; unknown_item_count: number }>;

type OpeningsRow = Readonly<{ total: number; unknown_region_count: number; sidos: readonly SidoJson[] }>;

/** 시도별 수 한 줄이다. 줄이 가리키는 시도 id는 FK라 코드가 늘 있다 — 없으면 원장이 깨진 것이라 메우지 않는다. */
function sidoOf(entry: SidoJson): IntakeTodaySidoRecord {
  const sido = intakeCodeOf(entry.sido);
  if (sido === null) throw new TypeError("Today intake sido code is missing");
  return { sido, shapeKeys: entry.shape_keys, count: entry.count };
}

export function singleRow<Row>(result: unknown, label: string): Row {
  const row = rows<Row>(result)[0];
  if (row === undefined) throw new TypeError(`${label} returned no row`);
  return row;
}

export function intakeCodeOf(json: IntakeCodeJson | null): IntakeTodayCodeRecord | null {
  if (json === null) return null;
  return { codeValueId: identifier(json.code_value_id), code: json.code, scheme: json.scheme, label: observedLabel(json.label) };
}

function optionalInstant(value: string | null) {
  return value === null ? null : instantOf(value);
}

/** 두 갈래가 함께 갖는 공고 사실이다. */
function sharedFactsOf(json: IntakeFactsJson) {
  return {
    auctionAttemptId: identifier(json.auction_attempt_id),
    organization: json.organization_id === null
      ? null
      : { organizationId: identifier(json.organization_id), label: observedLabel(json.organization_label) },
    title: observedLabel(json.title),
    displayBidNo: observedLabel(json.display_bid_no),
    sido: intakeCodeOf(json.sido),
    sigungu: intakeCodeOf(json.sigungu),
    // 통화 없는 금액은 해석할 수 없다. 두 mart 모두 DB check가 금액과 통화를 함께 묶는다.
    baseAmount: json.base_amount === null || json.currency === null ? null : moneyValue(json.base_amount, json.currency, false),
    floorRate: bidRateValue(json.floor_rate),
    itemLabel: observedLabel(json.item_label),
  };
}

/** 새 공고 한 줄의 사실을 도메인 값으로 닫는다. 어느 회차·묶음에 붙는지는 부르는 쪽이 덧붙인다. */
export function intakeNoticeFactsOf(json: IntakeFactsJson): IntakeNoticeFacts {
  return { ...sharedFactsOf(json), kind: "notices", closesAt: optionalInstant(json.closes_at), opensAt: optionalInstant(json.opens_at) };
}

/** 결과 한 줄의 사실이다. */
export function intakeResultFactsOf(json: IntakeFactsJson): IntakeResultFacts {
  return {
    ...sharedFactsOf(json),
    kind: "results",
    openedAt: optionalInstant(json.opened_at),
    winner: json.winner_party_id === null
      ? null
      : { supplierPartyId: identifier(json.winner_party_id), label: observedLabel(json.winner_label) },
    awardedBidRate: baseRelativeBidRateValue(json.awarded_bid_rate),
    listCount: json.list_count,
  };
}

function rowOf(kind: IntakeTodayKind, json: RowJson): IntakeTodayRowRecord {
  const facts = kind === "notices" ? intakeNoticeFactsOf(json) : intakeResultFactsOf(json);
  return { ...facts, runId: json.run_id, runRowCount: json.run_row_count, arrivedAt: instantOf(json.arrived_at) };
}

/** 갈래가 읽는 활성 build와, 결과 갈래면 그 뒤에 들어온 수집이다. 전국 현황판도 같은 것을 읽는다. 둘이 어긋나지 않게 한 스냅샷 안에서 부른다. */
export async function activeIntakeBuild(database: Pick<IntakeTodayDatabase, "execute">, kind: IntakeTodayKind): Promise<IntakeTodayBuild | null> {
  const lineage = await readActiveMartBuildLineage(database, MART_OF[kind]);
  if (lineage === null) return null;
  return { lineage, rounds: kind === "results" ? await readRoundSummarySource(database) : null };
}

export class DrizzleIntakeTodayReader implements IntakeTodayReader {
  constructor(private readonly database: IntakeTodayDatabase) {}

  activeBuild(kind: IntakeTodayKind): Promise<IntakeTodayBuild | null> {
    // 계보와 회차 요약 기준이 같은 build를 말하도록 한 스냅샷에서 읽는다.
    return this.database.transaction((snapshot) => activeIntakeBuild(snapshot, kind), { isolationLevel: "repeatable read", accessMode: "read only" });
  }

  async overview(scope: IntakeTodayScope): Promise<IntakeTodayOverviewRecord> {
    const row = rows<OverviewRow>(await this.database.execute(intakeTodayOverviewQuery(scope)))[0];
    if (row === undefined) throw new TypeError("Today intake overview returned no row");
    return {
      runs: row.runs.map((run) => ({
        runId: run.run_id,
        reconcile: run.reconcile,
        startedAt: instantOf(run.started_at),
        endedAt: instantOf(run.ended_at),
        count: run.count,
      })),
      sidos: row.sidos.map(sidoOf),
      unknownRegionCount: row.unknown_region_count,
      sampleCount: row.sample_count,
      eligibility: row.eligibility === null
        ? null
        : { areaCount: row.eligibility.area_count, unobservedCount: row.eligibility.unobserved_count },
    };
  }

  async page(scope: IntakeTodayScope & { readonly buildId: bigint }, query: IntakeTodayPageQuery): Promise<IntakeTodayPage> {
    const row = rows<PageRow>(await this.database.execute(intakeTodayPageQuery(scope, query)))[0];
    if (row === undefined) throw new TypeError("Today intake page returned no row");
    if (query.cursor !== null && !row.cursor_found) return { kind: "cursor-missing" };
    const found = row.rows.map((json) => rowOf(scope.kind, json));
    return { kind: "rows", rows: found.slice(0, query.limit), hasMore: found.length > query.limit, total: row.total };
  }

  async winners(scope: IntakeTodayScope & { readonly buildId: bigint }, limit: number): Promise<IntakeTodayWinnersRecord> {
    const row = singleRow<WinnersRow>(await this.database.execute(intakeTodayWinnersQuery(scope, limit)), "Today intake winners");
    return {
      results: row.results,
      awarded: row.awarded,
      top: row.top.map((entry) => ({
        rank: entry.rank,
        supplierPartyId: identifier(entry.supplier_party_id),
        label: observedLabel(entry.label),
        auctionCount: entry.auction_count,
      })),
    };
  }

  async itemCounts(scope: IntakeTodayScope & { readonly buildId: bigint }): Promise<IntakeTodayItemCountsRecord> {
    const row = singleRow<ItemCountsRow>(await this.database.execute(intakeTodayItemCountsQuery(scope)), "Today intake item counts");
    // 원자 여덟 개를 늘 같은 순서로 싣는다. 원자 체계는 이 여덟 글자만 품으므로 다른 열쇠는 오지 않는다.
    return { items: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: row.items[item] ?? 0 })), unknownItemCount: row.unknown_item_count };
  }

  async lastArrivalBefore(scope: IntakeTodayScope & { readonly buildId: bigint }): Promise<Temporal.Instant | null> {
    const row = singleRow<{ arrived_at: string | null }>(await this.database.execute(intakeLastArrivalBeforeQuery(scope)), "Today intake last arrival");
    return optionalInstant(row.arrived_at);
  }

  /**
   * 개찰 예정 공고가 있는 첫 날을 찾고 그날을 센다. 두 문장으로 나눈다 — 날짜를 값으로 받아야 planner가 둘째 범위를 하루로 보고 색인으로 읽는다
   * (`intakeFirstOpeningDayQuery`). 창 안에 개찰이 없으면 둘째 문장을 보내지 않는다.
   */
  async openings(input: { readonly rounds: RoundSummarySource | null; readonly from: Temporal.Instant; readonly until: Temporal.Instant; readonly asOf: Temporal.Instant }): Promise<IntakeOpeningsRecord> {
    return this.database.transaction(async (snapshot) => {
      const first = rows<{ day_start: string }>(await snapshot.execute(intakeFirstOpeningDayQuery(input)))[0];
      const dayStart = first === undefined ? null : optionalInstant(first.day_start);
      if (dayStart === null) return { dayStart: null, total: 0, sidos: [], unknownRegionCount: 0 };
      // KST에는 일광 절약 시간이 없어 하루는 늘 24시간이다.
      const dayEnd = dayStart.add({ hours: 24 });
      const row = singleRow<OpeningsRow>(await snapshot.execute(intakeOpeningsDayQuery({ rounds: input.rounds, dayStart, dayEnd, asOf: input.asOf })), "Intake openings");
      return { dayStart, total: row.total, sidos: row.sidos.map(sidoOf), unknownRegionCount: row.unknown_region_count };
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}
