/**
 * @module 책임: 전국 현황판 port를 읽기 전용 스냅샷 하나, 활성 build 둘과 지역·목록 SQL로 구현하고 JSON 행을 도메인 값으로 닫는다(#1182).
 *
 * 매핑은 좁히기만 한다. 값이 계약 밖이면 메우지 않고 예외로 올려 503이 되게 한다(AGENTS 3).
 */
import { Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import type { RoundSummaryBasis } from "../../../../../platform/database/round-summary/round-summary-basis";
import type { IntakeTodayBuild, IntakeTodayKind, IntakeTodayWindow } from "../../../application/intake-today-reader";
import {
  activeIntakeBuild,
  intakeCodeOf,
  intakeNoticeFactsOf,
  intakeResultFactsOf,
  singleRow,
  type IntakeCodeJson,
  type IntakeFactsJson,
  type IntakeTodayDatabase,
} from "../../../infrastructure/drizzle/drizzle-intake-today-reader";
import type {
  FeedFilter,
  FeedGroupPick,
  FeedGroupRecord,
  FeedPagePick,
  FeedRecord,
  NationalBoardReader,
  NationalBoardSnapshot,
  NationalBuilds,
  RegionCodeRecord,
  RegionCountRecord,
  SidoCodeRecord,
} from "../../application/national-board-reader";
import { feedGroupQuery, feedPageQuery, latestArrivalQuery } from "./national-feed-sql";
import { nextOpeningDayQuery, openingCountQuery, regionCodesQuery, regionCountsQuery, type ActiveLane } from "./region-counts-sql";

type Execute = Pick<IntakeTodayDatabase, "execute">;

type RegionCodeJson = Readonly<{ active: boolean; code: IntakeCodeJson | null }>;
type SidoRow = Readonly<{ sido: RegionCodeJson; shape_keys: readonly string[]; sigungus: readonly RegionCodeJson[] }>;
type CountRow = Readonly<{
  sido_id: string | null;
  sigungu_id: string | null;
  notices: number;
  results: number;
  openings: number;
  opened: number;
}>;
type FeedRow = Readonly<{
  total: number;
  has_more: boolean;
  groups: readonly Readonly<{ kind: "notices" | "results"; arrived_at: string; count: number; rows: readonly IntakeFactsJson[] }>[];
}>;

const NO_FEED: FeedRecord = { total: 0, groups: [], hasMore: false };

function regionCode(json: RegionCodeJson): RegionCodeRecord {
  const code = intakeCodeOf(json.code);
  if (code === null) throw new TypeError("National board region code is missing");
  return { ...code, active: json.active };
}

function regionCount(row: CountRow): RegionCountRecord {
  return {
    sidoId: row.sido_id === null ? null : BigInt(row.sido_id),
    sigunguId: row.sigungu_id === null ? null : BigInt(row.sigungu_id),
    counts: { notices: row.notices, results: row.results, openings: row.openings, opened: row.opened },
  };
}

function feedGroup(json: FeedRow["groups"][number]): FeedGroupRecord {
  const base = { arrivedAt: Temporal.Instant.from(json.arrived_at), count: json.count };
  switch (json.kind) {
    case "notices":
      return { ...base, kind: json.kind, rows: json.rows.map(intakeNoticeFactsOf) };
    case "results":
      return { ...base, kind: json.kind, rows: json.rows.map(intakeResultFactsOf) };
  }
}

class DrizzleNationalBoardSnapshot implements NationalBoardSnapshot {
  readonly builds: NationalBuilds;
  readonly roundSummary: RoundSummaryBasis | null;

  constructor(private readonly database: Execute, private readonly active: Readonly<Record<IntakeTodayKind, IntakeTodayBuild | null>>) {
    this.builds = { notices: active.notices?.lineage ?? null, results: active.results?.lineage ?? null };
    this.roundSummary = active.results?.rounds ?? null;
  }

  async regionCodes(asOf: Temporal.Instant): Promise<readonly SidoCodeRecord[]> {
    const rows = await this.read<SidoRow>(regionCodesQuery(asOf));
    return rows.map((row) => ({ ...regionCode(row.sido), shapeKeys: row.shape_keys, sigungus: row.sigungus.map(regionCode) }));
  }

  async regionCounts(window: IntakeTodayWindow): Promise<readonly RegionCountRecord[]> {
    const lanes = this.lanes(null);
    return lanes.length === 0 ? [] : (await this.read<CountRow>(regionCountsQuery(lanes, window))).map(regionCount);
  }

  async nextOpening(from: Temporal.Instant, until: Temporal.Instant) {
    const rounds = this.active.results?.rounds ?? null;
    if (rounds === null) return null;
    const [first] = await this.read<{ day_start: string }>(nextOpeningDayQuery({ rounds, from, until }));
    if (first === undefined) return null;
    const dayStart = Temporal.Instant.from(first.day_start);
    // KST에는 일광 절약 시간이 없어 하루는 늘 24시간이다.
    const day = { rounds, dayStart, dayEnd: dayStart.add({ hours: 24 }) };
    const { openings } = singleRow<{ openings: number }>(await this.database.execute(openingCountQuery(day)), "National board opening count");
    return { dayStart, openings };
  }

  async latestArrival(from: Temporal.Instant, until: Temporal.Instant): Promise<Temporal.Instant | null> {
    const lanes = this.lanes(null);
    if (lanes.length === 0) return null;
    const row = singleRow<{ arrived_at: string | null }>(await this.database.execute(latestArrivalQuery(lanes, from, until)), "National board latest arrival");
    return row.arrived_at === null ? null : Temporal.Instant.from(row.arrived_at);
  }

  feedPage(window: IntakeTodayWindow, filter: FeedFilter, pick: FeedPagePick): Promise<FeedRecord> {
    return this.feed(filter, (lanes) => feedPageQuery({ lanes, window, filter }, pick));
  }

  feedGroup(window: IntakeTodayWindow, filter: FeedFilter, pick: FeedGroupPick): Promise<FeedRecord> {
    return this.feed(filter, (lanes) => feedGroupQuery({ lanes, window, filter }, pick));
  }

  private async feed(filter: FeedFilter, query: (lanes: readonly ActiveLane[]) => SQL): Promise<FeedRecord> {
    const lanes = this.lanes(filter.kind);
    if (lanes.length === 0) return NO_FEED;
    const row = singleRow<FeedRow>(await this.database.execute(query(lanes)), "National board feed");
    return { total: row.total, hasMore: row.has_more, groups: row.groups.map(feedGroup) };
  }

  /** 읽을 갈래 가운데 활성 build가 있는 것이다. */
  private lanes(only: FeedFilter["kind"]): readonly ActiveLane[] {
    return (["notices", "results"] as const).flatMap((kind) => {
      const build = this.active[kind];
      return build === null || (only !== null && only !== kind) ? [] : [{ kind, buildId: build.lineage.buildId, rounds: build.rounds }];
    });
  }

  private async read<Row>(query: SQL): Promise<readonly Row[]> {
    const result = await this.database.execute(query);
    if (!Array.isArray(result)) throw new TypeError("National board query returned no rows");
    return result as readonly Row[];
  }
}

export class DrizzleNationalBoardReader implements NationalBoardReader {
  constructor(private readonly database: IntakeTodayDatabase) {}

  inSnapshot<Value>(read: (snapshot: NationalBoardSnapshot) => Promise<Value>): Promise<Value> {
    return this.database.transaction(async (transaction) => {
      const notices = await activeIntakeBuild(transaction, "notices");
      const results = await activeIntakeBuild(transaction, "results");
      return read(new DrizzleNationalBoardSnapshot(transaction, { notices, results }));
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}
