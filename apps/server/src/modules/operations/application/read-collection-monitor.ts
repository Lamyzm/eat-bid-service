/**
 * @module 책임: 운영자 수집 관제 보드와 모드 상세를 한 관측 시각으로 읽는 use case와 그 typed failure를 소유한다(ADR 0092, #574).
 *
 * 인가(운영자인가)는 controller의 guard가 진다. 이 use case는 판정하지 않는다 — 상태 색은 열린 위반에서 화면이 고른다(ADR 0092 결정 5).
 * 관측 시각을 여기서 한 번 정해 reader에 넘기는 이유는, 판정 창·7일 실패 수와 화면의 경과 시간이 같은 "지금"을 기준으로 해야 해서다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type {
  CollectionBoardRecord,
  CollectionMonitorReader,
  CollectionSourceDetailRecord,
} from "./collection-monitor-reader";

/** 수집 원장·감시 원장을 읽지 못했다. 공개 응답은 `DEPENDENCY_UNAVAILABLE` 503 하나이고 원인은 `cause`로만 남는다. */
export class CollectionMonitorUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Collection monitor storage is unavailable", { cause });
    this.name = "CollectionMonitorUnavailable";
  }
}

/** 그런 수집 소스·모드 행이 없다. */
export class CollectionSourceNotFound extends Error {
  constructor(readonly collectionSourceId: bigint) {
    super(`Collection source ${collectionSourceId} was not found`);
    this.name = "CollectionSourceNotFound";
  }
}

export class ReadCollectionMonitor {
  constructor(private readonly reader: CollectionMonitorReader, private readonly clock: Clock) {}

  board(): Effect.Effect<CollectionBoardRecord & { readonly observedAt: Temporal.Instant }, CollectionMonitorUnavailable> {
    const observedAt = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.readBoard(observedAt),
      catch: (cause) => new CollectionMonitorUnavailable(cause),
    }).pipe(Effect.map((board) => ({ ...board, observedAt })));
  }

  source(collectionSourceId: bigint): Effect.Effect<
    CollectionSourceDetailRecord & { readonly observedAt: Temporal.Instant },
    CollectionMonitorUnavailable | CollectionSourceNotFound
  > {
    const observedAt = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.readSource(collectionSourceId, observedAt),
      catch: (cause) => new CollectionMonitorUnavailable(cause),
    }).pipe(Effect.flatMap((detail) => detail === null
      ? Effect.fail(new CollectionSourceNotFound(collectionSourceId))
      : Effect.succeed({ ...detail, observedAt })));
  }
}
