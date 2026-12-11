/**
 * @module 책임: 로그인한 고객의 준비 상태(사업장별 확장 연결, 이용권 기간 판정)를 정하는 use case를 소유한다(ADR 0096 결정 1, #693).
 *
 * 이용권과 상관없이 읽는다 — 이용권이 없는 고객이 다음 할 일을 보는 자리다. 자리 걸림(ADR 0116)은 넣지 않는다.
 * `만료 7일 전`의 창은 운영 고객 목록과 같은 상수를 써 두 화면이 어긋나지 않게 한다.
 */
import type { Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { passStanding, type PassStanding } from "../../entitlement/domain/pass-standing";
import { operatorCustomerEndingDays } from "./browse-operator-customers";
import { ReadinessDependencyUnavailable, type ReadinessBusinessRecord, type ReadinessReader } from "./readiness-reader";

export interface MyReadinessRecord {
  readonly businesses: readonly ReadinessBusinessRecord[];
  readonly pass: PassStanding;
}

export class GetMyReadiness {
  constructor(
    private readonly reader: ReadinessReader,
    private readonly clock: Clock,
  ) {}

  execute(principal: ResolvedPrincipal): Effect.Effect<MyReadinessRecord, ReadinessDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.reader.read(principal.workspace.workspaceId),
      catch: (cause) => new ReadinessDependencyUnavailable(cause),
    }).pipe(Effect.map((facts) => ({
      businesses: facts.businesses,
      pass: passStanding(facts.passes, this.clock.now(), operatorCustomerEndingDays),
    })));
  }
}
