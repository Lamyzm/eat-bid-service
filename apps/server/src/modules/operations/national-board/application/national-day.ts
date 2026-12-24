/**
 * @module 책임: 전국 현황판의 두 읽기가 함께 쓰는 하루 — 서버 시계의 KST 오늘과 그 반열림 구간 — 와 저장소 실패를 소유한다(#1182).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import { kstDateOf, kstDayAfter, kstDayStart, type KstDate } from "../../../procurement/domain/kst-day";
import type { IntakeTodayWindow } from "../../application/intake-today-reader";
import type { NationalBuilds } from "./national-board-reader";

/** 오늘 줄을 고르고(오늘 수집과 같은 줄) 지역으로 나누고 받은 시각으로 묶는 규칙의 버전이다(AGENTS 7). */
export const INTAKE_NATIONAL_CALCULATION_VERSION = "intake-national-2";

export interface NationalDay {
  readonly day: KstDate;
  readonly window: IntakeTodayWindow;
}

/** 응답 두 개가 함께 싣는 기준이다. */
export interface NationalBasis extends NationalDay {
  readonly builds: NationalBuilds;
  readonly roundSummary: RoundSummaryBasis | null;
}

/** 그 KST 날짜 하루의 구간이다. `asOf`는 읽은 시각이라 지난 날의 구간에도 지금이 들어간다. */
export function dayWindow(day: KstDate, asOf: Temporal.Instant): IntakeTodayWindow {
  return { from: kstDayStart(day), until: kstDayAfter(day), asOf };
}

export function nationalDay(clock: Clock): NationalDay {
  const asOf = clock.now();
  const day = kstDateOf(asOf);
  return { day, window: dayWindow(day, asOf) };
}

/** 회차 요약이나 열린 공고 snapshot을 읽지 못했다. 공개 응답은 `DEPENDENCY_UNAVAILABLE` 503 하나다. */
export class NationalBoardUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("National board storage is unavailable", { cause });
    this.name = "NationalBoardUnavailable";
  }
}

export function readNational<Value>(read: () => Promise<Value>): Effect.Effect<Value, NationalBoardUnavailable> {
  return Effect.tryPromise({ try: read, catch: (cause) => new NationalBoardUnavailable(cause) });
}
