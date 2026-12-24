/**
 * @module 책임: 오늘 수집을 한 관측 시각·한 활성 build로 고정해 회차 띠·시도별 건수·줄 한 쪽을 읽는 use case와 그 typed failure를 소유한다(05 §5.5).
 *
 * "오늘"은 서버 시계의 KST 달력일이다. 관측 시각과 build를 여기서 한 번 정해 세 읽기에 같이 넘긴다 — 읽기 사이에 build가 바뀌면 회차 띠의
 * 건수와 줄이 다른 build를 말한다. 캐시는 두지 않는다: 회차와 build가 따로 바뀌어 캐시 키를 잡을 수 없고, 읽기는 색인 범위 한 번이다.
 *
 * 참가제한지역 거름(`eligibilityAreaIds`)은 줄과 숫자를 같은 scope에서 함께 거른다. 거르는 줄을 줄 읽기에만 걸고 회차 띠·시도별 건수를 전국
 * 그대로 두면, `내 지역 N건`이라는 머리 숫자와 아래 줄이 서로 다른 집합을 말한다. 시도(`sidoId`)는 이와 달리 줄만 거른다 — 지도가 시도 하나를
 * 고른 채로도 나머지 시도 건수를 그려야 하기 때문이다.
 */
import { AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../../procurement/domain/kst-day";
import { KST_TIME_ZONE } from "../../procurement/domain/kst-month";
import type { MartBuildLineage } from "../../procurement/application/mart-build-lineage";
import {
  NO_INTAKE_TODAY_ROW_FILTER,
  type IntakeTodayItemCountsRecord,
  type IntakeTodayKind,
  type IntakeTodayOverviewRecord,
  type IntakeTodayReader,
  type IntakeTodayRowFilter,
  type IntakeTodayRowRecord,
  type IntakeTodayWindow,
  type IntakeTodayWinnersRecord,
} from "./intake-today-reader";

/**
 * 회차에 줄을 붙이는 규칙의 판이다(AGENTS 7). 규칙(받은 시각 직전에 끝난 갈래 회차, 갈래 ↔ 모드 대응)이 바뀌면 올린다.
 */
export const INTAKE_TODAY_CALCULATION_VERSION = "intake-today-2";

/** 수집 원장이나 mart를 읽지 못했다. 공개 응답은 `DEPENDENCY_UNAVAILABLE` 503 하나다. */
export class IntakeTodayUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Today intake storage is unavailable", { cause });
    this.name = "IntakeTodayUnavailable";
  }
}

/** 쪽 키의 줄이 오늘 줄(같은 거름)에 없다. 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못해 400으로 낸다. */
export class IntakeTodayCursorMissing extends Error {
  readonly code = "INVALID_REQUEST" as const;

  constructor() {
    super("Today intake cursor row is no longer listed");
    this.name = "IntakeTodayCursorMissing";
  }
}

export interface IntakeTodayInput {
  readonly kind: IntakeTodayKind;
  /** eaT 공고지역 시도의 code value id다. 줄만 거르고 회차 띠·시도별 건수는 거르지 않는다. */
  readonly sidoId: bigint | null;
  /**
   * eaT 참가제한지역의 code value id 목록이다. 줄과 함께 회차 띠·시도별 건수·표본 수를 거른다. 화면이 보낸 목록이며 서버가 계정에서 읽지
   * 않는다 — 그래서 결과는 계정과 무관한 공개 사실이고 서버 재사용을 더한다면 키에 이 목록과 활성 build를 넣는다(ADR 0113 결정 3).
   */
  readonly eligibilityAreaIds: readonly bigint[] | null;
  readonly runId: string | null;
  readonly cursor: bigint | null;
  /** 덧붙일 칸이다(#1243). 없으면(옛 호출) 아무것도 덧붙이지 않는다. */
  readonly include?: { readonly recent: boolean; readonly winners: boolean; readonly itemCounts: boolean };
  /** 새 공고 최근 목록의 거름이다. 회차 묶음 줄과 숫자는 거르지 않는다. */
  readonly filter?: IntakeTodayRowFilter;
}

/** 최근 목록이다. `total`은 쪽 크기와 상관없이 거름(시도·품목·찾기)을 통과한 오늘 줄 수다. */
export interface IntakeTodayRecent {
  readonly total: number;
  readonly rows: readonly IntakeTodayRowRecord[];
  /** 새 공고 갈래만: 그 날 앞에서 새 공고가 마지막으로 들어온 KST 날이다. 없으면 null이다. */
  readonly lastNoticeDay: KstDate | null;
}

export interface IntakeToday {
  readonly kind: IntakeTodayKind;
  readonly day: KstDate;
  readonly asOf: Temporal.Instant;
  readonly lineage: MartBuildLineage | null;
  readonly overview: IntakeTodayOverviewRecord;
  readonly rows: readonly IntakeTodayRowRecord[];
  readonly nextCursor: bigint | null;
  /** 묻지 않았으면 없다. */
  readonly recent?: IntakeTodayRecent;
  readonly winners?: IntakeTodayWinnersRecord;
  readonly itemCounts?: IntakeTodayItemCountsRecord;
}

export interface IntakeTodayPaging {
  readonly pageSize: number;
  readonly perRun: number;
  /** 최근 목록 줄 수다. 공개 계약 `intakeTodayRecentRows`와 같다. 없으면 60이다. */
  readonly recentRows?: number;
  /** 낙찰 업체 순위 업체 수다. 공개 계약 `maxIntakeTodayWinners`와 같다. 없으면 10이다. */
  readonly winners?: number;
}

const RECENT_ROWS = 60;
const WINNERS = 10;

/** 활성 build가 없을 때 물은 칸이다. 줄이 없으므로 0건이다 — 칸을 빼면 화면이 물은 칸을 못 받았다고 읽는다. */
function emptyExtras(input: IntakeTodayInput): Pick<IntakeToday, "recent" | "winners" | "itemCounts"> {
  const include = input.include ?? { recent: false, winners: false, itemCounts: false };
  return {
    ...(include.recent ? { recent: { total: 0, rows: [], lastNoticeDay: null } } : {}),
    ...(include.winners && input.kind === "results" ? { winners: { results: 0, awarded: 0, top: [] } } : {}),
    ...(include.itemCounts && input.kind === "notices"
      ? { itemCounts: { items: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: 0 })), unknownItemCount: 0 } }
      : {}),
  };
}

function kstDayOf(instant: Temporal.Instant): KstDate {
  return kstDate(instant.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().toString());
}

export class ReadIntakeToday {
  constructor(
    private readonly reader: IntakeTodayReader,
    private readonly clock: Clock,
    private readonly paging: IntakeTodayPaging,
  ) {}

  execute(input: IntakeTodayInput): Effect.Effect<IntakeToday, IntakeTodayUnavailable | IntakeTodayCursorMissing> {
    const asOf = this.clock.now();
    const day = kstDayOf(asOf);
    const window: IntakeTodayWindow = { from: kstDayStart(day), until: kstDayAfter(day), asOf };
    return Effect.tryPromise({
      try: () => this.read(input, day, window),
      catch: (cause) => new IntakeTodayUnavailable(cause),
    }).pipe(Effect.flatMap((result) => (result === "cursor-missing" ? Effect.fail(new IntakeTodayCursorMissing()) : Effect.succeed(result))));
  }

  private async read(input: IntakeTodayInput, day: KstDate, window: IntakeTodayWindow): Promise<IntakeToday | "cursor-missing"> {
    const build = await this.reader.activeBuild(input.kind);
    const lineage = build?.lineage ?? null;
    const buildId = lineage?.buildId ?? null;
    const scope = { kind: input.kind, buildId, rounds: build?.rounds ?? null, window, eligibilityAreaIds: input.eligibilityAreaIds };
    const overview = await this.reader.overview(scope);
    const base = { kind: input.kind, day, asOf: window.asOf, lineage, overview };
    // 활성 build가 없으면 줄이 없다. run이 끝나도 build 전에는 화면 줄이 생기지 않는다(05 §5.5). 쪽 키를 보냈다면 그 줄도 없다.
    if (buildId === null) return input.cursor === null ? { ...base, rows: [], nextCursor: null, ...emptyExtras(input) } : "cursor-missing";
    const page = await this.reader.page({ ...scope, buildId }, {
      sidoId: input.sidoId,
      runId: input.runId,
      cursor: input.cursor,
      perRun: this.paging.perRun,
      limit: this.paging.pageSize,
    });
    if (page.kind === "cursor-missing") return "cursor-missing";
    const last = page.rows.at(-1);
    const extras = await this.extras(input, { ...scope, buildId });
    return { ...base, rows: page.rows, nextCursor: page.hasMore && last !== undefined ? last.auctionAttemptId : null, ...extras };
  }

  /**
   * 덧붙일 칸이다(#1243). 같은 활성 build·같은 관측 시각을 쓴다 — 회차 묶음 줄과 최근 목록·순위가 다른 build를 말하지 않게 한다. 최근 목록은 회차로
   * 자르지 않고 받은 시각 늦은 순 앞 줄이며 쪽 키 없이 첫 쪽만이다. 품목 수·순위는 시도·품목·찾기 거름과 상관없이 오늘 전체로 센다.
   */
  private async extras(
    input: IntakeTodayInput,
    scope: Parameters<IntakeTodayReader["page"]>[0],
  ): Promise<Pick<IntakeToday, "recent" | "winners" | "itemCounts">> {
    const include = input.include ?? { recent: false, winners: false, itemCounts: false };
    const recentPage = !include.recent ? null : await this.reader.page(scope, {
      sidoId: input.sidoId,
      runId: null,
      cursor: null,
      perRun: null,
      limit: this.paging.recentRows ?? RECENT_ROWS,
      filter: input.kind === "notices" ? input.filter ?? NO_INTAKE_TODAY_ROW_FILTER : undefined,
    });
    const lastArrival = include.recent && input.kind === "notices" ? await this.reader.lastArrivalBefore(scope) : null;
    const winners = include.winners && input.kind === "results" ? await this.reader.winners(scope, this.paging.winners ?? WINNERS) : undefined;
    const itemCounts = include.itemCounts && input.kind === "notices" ? await this.reader.itemCounts(scope) : undefined;
    return {
      ...(recentPage === null || recentPage.kind !== "rows"
        ? {}
        : { recent: { total: recentPage.total, rows: recentPage.rows, lastNoticeDay: lastArrival === null ? null : kstDayOf(lastArrival) } }),
      ...(winners === undefined ? {} : { winners }),
      ...(itemCounts === undefined ? {} : { itemCounts }),
    };
  }
}
