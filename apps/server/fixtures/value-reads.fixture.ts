/** 값 재료 읽기(`ValueReads`)를 기다림 없이 만든다. 시험이 실패 기록을 보려면 `failures`를 넘긴다. */
import { fixedClock, Temporal, type Clock } from "@eatbid/domain";

import { ValueReads, type ValueReadFailure } from "../src/modules/procurement/shared/value-reads/application/value-reads";

export function valueReads(options: {
  readonly failures?: ValueReadFailure[];
  readonly clock?: Clock;
  readonly isTransient?: (error: unknown) => boolean;
} = {}): ValueReads {
  return new ValueReads(
    options.clock ?? fixedClock(Temporal.Instant.from("2026-12-06T01:00:00Z")),
    (failure) => { options.failures?.push(failure); },
    options.isTransient ?? (() => true),
    async () => undefined,
  );
}
