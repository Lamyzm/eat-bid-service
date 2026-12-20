/**
 * @module 책임: 로그인한 사람이 그 요청의 workspace에서 내 결과를 어디까지 확인했는지 '확인함' 커서를 앞으로 옮기는 use case와,
 * 요청 시각을 서버 시각에서 자르는 규칙을 소유한다(ADR 0129 결정 2).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import {
  ResultSeenCursorDependencyUnavailable,
  type ResultSeenCursorRecord,
  type ResultSeenCursorStore,
} from "./result-seen-cursor-repository";

/**
 * 요청 시각이 서버의 지금보다 늦으면 지금으로 자른다. 홈이 준 발행 시각은 지금보다 늦을 수 없지만, 늦은 값이 들어오면 그 사이에
 * 발행될 결과가 나오기도 전에 확인 처리된다. 거절하지 않고 자르는 까닭은 pod 사이 시계 차이처럼 정상 경로에서도 몇 초 늦을 수 있기
 * 때문이다 — 거절하면 사용자는 아무것도 하지 않았는데 오류를 본다.
 *
 * 마이크로초 아래는 버린다. PostgreSQL `timestamptz`는 마이크로초까지 담고 넘치는 자리는 반올림하므로, 나노초가 든 시각을 그대로 넘기면
 * 커서가 요청보다 늦은 자리에 저장될 수 있다. 그러면 정확히 그 마이크로초에 발행된 결과가 보이지 않은 채 확인 처리된다.
 */
export function clampSeenThrough(requested: Temporal.Instant, now: Temporal.Instant): Temporal.Instant {
  const bounded = Temporal.Instant.compare(requested, now) > 0 ? now : requested;
  return bounded.round({ smallestUnit: "microsecond", roundingMode: "floor" });
}

export class MarkMyResultsSeen {
  constructor(
    private readonly store: ResultSeenCursorStore,
    private readonly clock: Clock,
  ) {}

  /**
   * 키는 세션이 해소한 principal과 그 요청의 workspace에서만 만든다. 입력에 다른 id를 받는 자리가 없으므로 다른 사람·다른 workspace의
   * 커서를 옮길 길이 없다. owner 권한을 묻지 않는다 — 확인은 그 사람 자신의 기록이다.
   */
  execute(input: {
    readonly principal: ResolvedPrincipal;
    readonly seenThrough: Temporal.Instant;
  }): Effect.Effect<ResultSeenCursorRecord, ResultSeenCursorDependencyUnavailable> {
    // 지금은 Effect를 실행할 때 읽는다. 만들 때 읽으면 늦게 실행된 Effect가 지난 시각으로 자른다.
    return Effect.suspend(() => {
      const now = this.clock.now();
      return Effect.tryPromise({
        try: () => this.store.advanceCursor({
          key: { workspaceId: input.principal.workspace.workspaceId, principalId: input.principal.principalId },
          seenThrough: clampSeenThrough(input.seenThrough, now),
          now,
        }),
        catch: (cause) => new ResultSeenCursorDependencyUnavailable(cause),
      });
    });
  }
}
