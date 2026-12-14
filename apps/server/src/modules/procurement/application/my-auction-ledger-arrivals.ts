/**
 * @module 책임: 결과 화면 `내 공고`의 바뀐 줄 — 보낸 회차 요약 build 뒤 결과가 바뀐 고른 달·사업장의 (공고, 사업장) 키 — 을 읽어 `rows`/`reload`로
 * 내는 use case를 소유한다(02-live-intake §2.3, 04-results §4.2 ②).
 *
 * 줄 내용은 싣지 않는다. 화면은 키의 공고 id로 장부를 `ids=`로 다시 읽어 바꿔 끼운다 — 줄을 만드는 규칙이 장부 읽기 한 곳에만 있게.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonthOf, type KstMonth } from "../domain/kst-month";
import { ProcurementDependencyUnavailable } from "./failures";
import { monthWindow, partiesOf, rowKeysOf, selectMyLedgerBusinesses } from "./my-auction-ledger";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";

/** 한 번에 돌려주는 바뀐 줄의 상한이다. 공개 계약 `maxMyAuctionLedgerArrivals`와 같다. 넘으면 다시 읽기다. */
const MAX_ARRIVALS = 100;

export type MyAuctionLedgerArrivalsRecord =
  | {
    readonly kind: "rows";
    readonly keys: readonly {
      readonly auctionAttemptId: bigint;
      readonly registeredBusinessId: bigint;
      readonly arrivedAt: Temporal.Instant | null;
    }[];
    readonly throughBuildId: bigint;
    readonly asOf: Temporal.Instant;
  }
  | { readonly kind: "reload"; readonly asOf: Temporal.Instant };

export class ListMyAuctionLedgerArrivals {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly reader: MyAuctionLedgerReader,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly workspaceId: bigint;
    readonly month: KstMonth | null;
    readonly businessIds: readonly bigint[] | null;
    readonly sinceBuildId: bigint;
  }): Effect.Effect<MyAuctionLedgerArrivalsRecord, ProcurementDependencyUnavailable | RegisteredBusinessForbidden> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: {
    readonly workspaceId: bigint;
    readonly month: KstMonth | null;
    readonly businessIds: readonly bigint[] | null;
    readonly sinceBuildId: bigint;
  }): Promise<MyAuctionLedgerArrivalsRecord> {
    const asOf = this.clock.now();
    const selected = await this.snapshot.run((handle) => selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds));
    const changed = await this.reader.listChangedKeys({
      ...monthWindow(input.month ?? kstMonthOf(asOf), asOf),
      supplierPartyIds: partiesOf(selected),
      registeredBusinessIds: selected.map((business) => business.registeredBusinessId),
      sinceBuildId: input.sinceBuildId,
      limit: MAX_ARRIVALS,
    });
    // 비교할 수 없거나 너무 많으면 다시 읽기다. 화면은 표를 갈아엎지 않고 사용자가 누를 때 읽는다.
    if (changed.kind !== "rows") return { kind: "reload", asOf };
    const keys = new Map<string, { auctionAttemptId: bigint; registeredBusinessId: bigint; arrivedAt: Temporal.Instant | null }>();
    for (const { key, arrivedAt } of changed.keys) {
      for (const registeredBusinessId of rowKeysOf(key, selected)) {
        keys.set(`${key.auctionAttemptId}-${registeredBusinessId}`, { auctionAttemptId: key.auctionAttemptId, registeredBusinessId, arrivedAt });
      }
    }
    // 업체 하나가 사업장 여럿으로 펴지면 상한을 넘을 수 있다. 계약의 상한을 지켜 다시 읽기로 돌린다.
    if (keys.size > MAX_ARRIVALS) return { kind: "reload", asOf };
    return { kind: "rows", keys: [...keys.values()], throughBuildId: changed.throughBuildId, asOf };
  }
}
