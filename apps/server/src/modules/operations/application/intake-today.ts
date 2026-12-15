/**
 * @module 책임: 오늘 수집을 한 관측 시각·한 활성 build로 고정해 회차 띠·시도별 건수·줄 한 쪽을 읽는 use case와 그 typed failure를 소유한다(05 §5.5).
 *
 * "오늘"은 서버 시계의 KST 달력일이다. 관측 시각과 build를 여기서 한 번 정해 세 읽기에 같이 넘긴다 — 읽기 사이에 build가 바뀌면 회차 띠의
 * 건수와 줄이 다른 build를 말한다. 캐시는 두지 않는다: 회차와 build가 따로 바뀌어 캐시 키를 잡을 수 없고, 읽기는 색인 범위 한 번이다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../../procurement/domain/kst-day";
import { KST_TIME_ZONE } from "../../procurement/domain/kst-month";
import type { MartBuildLineage } from "../../procurement/application/mart-build-lineage";
import type {
  IntakeTodayKind,
  IntakeTodayOverviewRecord,
  IntakeTodayReader,
  IntakeTodayRowRecord,
  IntakeTodayWindow,
} from "./intake-today-reader";

/**
 * 회차에 줄을 붙이는 규칙의 판이다(AGENTS 7). 규칙(받은 시각 직전에 끝난 갈래 회차, 갈래 ↔ 모드 대응)이 바뀌면 올린다.
 */
export const INTAKE_TODAY_CALCULATION_VERSION = "intake-today-1";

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
  readonly sidoId: bigint | null;
  readonly runId: string | null;
  readonly cursor: bigint | null;
}

export interface IntakeToday {
  readonly kind: IntakeTodayKind;
  readonly day: KstDate;
  readonly asOf: Temporal.Instant;
  readonly lineage: MartBuildLineage | null;
  readonly overview: IntakeTodayOverviewRecord;
  readonly rows: readonly IntakeTodayRowRecord[];
  readonly nextCursor: bigint | null;
}

export interface IntakeTodayPaging {
  readonly pageSize: number;
  readonly perRun: number;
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
    const lineage = await this.reader.activeBuild(input.kind);
    const buildId = lineage?.buildId ?? null;
    const scope = { kind: input.kind, buildId, window };
    const overview = await this.reader.overview(scope);
    const base = { kind: input.kind, day, asOf: window.asOf, lineage, overview };
    // 활성 build가 없으면 줄이 없다. run이 끝나도 build 전에는 화면 줄이 생기지 않는다(05 §5.5). 쪽 키를 보냈다면 그 줄도 없다.
    if (buildId === null) return input.cursor === null ? { ...base, rows: [], nextCursor: null } : "cursor-missing";
    const page = await this.reader.page({ ...scope, buildId }, {
      sidoId: input.sidoId,
      runId: input.runId,
      cursor: input.cursor,
      perRun: this.paging.perRun,
      limit: this.paging.pageSize,
    });
    if (page.kind === "cursor-missing") return "cursor-missing";
    const last = page.rows.at(-1);
    return { ...base, rows: page.rows, nextCursor: page.hasMore && last !== undefined ? last.auctionAttemptId : null };
  }
}
