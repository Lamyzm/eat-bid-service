/**
 * @module 책임: 수집 표지를 한 관측 시각으로 읽고 갈래마다 판정해 내는 use case와 그 typed failure를 소유한다(ADR 0121 결정 4·5).
 *
 * 관측 시각을 여기서 한 번 정해 reader와 판정에 같이 넘긴다. run을 자르는 "지금"과 30분·90분을 세는 "지금"이 다르면 같은 원장이
 * 두 상태로 보인다. 캐시는 두지 않는다 — 인덱스 몇 번 읽기라 싸고, run 상태는 build와 따로 바뀌어 캐시 키를 잡을 수 없다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { judgeIntakeLane, type IntakeStateValue } from "./intake-status-judge";
import type { IntakeLaneRecord, IntakeStatusReader, IntakeVisibleBuildsRecord } from "./intake-status-reader";

/** 수집 원장을 읽지 못했다. 공개 응답은 `DEPENDENCY_UNAVAILABLE` 503 하나이고 화면은 `unknown`으로 그린다. 원인은 `cause`로만 남는다. */
export class IntakeStatusUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Intake status storage is unavailable", { cause });
    this.name = "IntakeStatusUnavailable";
  }
}

export interface JudgedIntakeLane {
  readonly state: IntakeStateValue;
  readonly lastPublishedAt: Temporal.Instant | null;
  readonly runningSince: Temporal.Instant | null;
}

export interface IntakeStatus {
  readonly notices: JudgedIntakeLane;
  readonly results: JudgedIntakeLane;
  readonly visible: IntakeVisibleBuildsRecord;
  readonly asOf: Temporal.Instant;
}

function judged(lane: IntakeLaneRecord, asOf: Temporal.Instant): JudgedIntakeLane {
  return { state: judgeIntakeLane(lane, asOf), lastPublishedAt: lane.lastPublishedAt, runningSince: lane.runningSince };
}

export class ReadIntakeStatus {
  constructor(private readonly reader: IntakeStatusReader, private readonly clock: Clock) {}

  execute(): Effect.Effect<IntakeStatus, IntakeStatusUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.read(asOf),
      catch: (cause) => new IntakeStatusUnavailable(cause),
    }).pipe(Effect.map((record) => ({
      notices: judged(record.notices, asOf),
      results: judged(record.results, asOf),
      visible: record.visible,
      asOf,
    })));
  }
}
