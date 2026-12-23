/**
 * @module 책임: 최근 넣은 지역 — 요청 계정의 고른 사업장들이 지난 90일 개찰 명단에 낸 공고를 참가제한지역마다 센 수 — 을 소유 판정과 함께 읽는
 * use case를 소유한다(#1246). 넣을 공고의 `최근 넣은` 칩과 `참가 제한 지역` 칸이 쓴다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { partiesOf, selectMyLedgerBusinesses, type MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { RecentBidAreaReader, RecentBidAreaRecord } from "./recent-bid-area-reader";

/** 센 창의 길이(일)다. 넣을 공고 시안의 "석 달"이다. 달력 달이 아니라 요청 시각에서 거꾸로 잰 90일이라 달이 바뀌어도 창이 갑자기 비지 않는다. */
export const RECENT_BID_AREA_DAYS = 90;
/** 싣는 지역 수다. 공개 계약 `maxRecentBidAreas`와 같다. */
export const RECENT_BID_AREA_LIMIT = 6;
export const RECENT_BID_AREAS_CALCULATION_VERSION = "recent-areas-1";

export interface MyRecentBidAreasRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant };
  readonly businesses: readonly MyLedgerBusiness[];
  readonly areas: readonly RecentBidAreaRecord[];
  readonly firmRoundLineage: MartBuildLineage | null;
  readonly eligibilityRoundLineage: MartBuildLineage | null;
}

export class ListMyRecentBidAreas {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly areas: RecentBidAreaReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Effect.Effect<
    MyRecentBidAreasRecord,
    ProcurementDependencyUnavailable | RegisteredBusinessForbidden
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Promise<MyRecentBidAreasRecord> {
    const asOf = this.clock.now();
    const window = { openedFrom: asOf.subtract({ hours: 24 * RECENT_BID_AREA_DAYS }), openedBefore: asOf };
    return this.snapshot.run(async (handle) => {
      // 소유 판정을 사실 조회보다 먼저 한다. 남의 사업장 id면 403이고 기록 유무가 응답으로 새지 않는다.
      const selected = await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds);
      const counted = await this.areas.countAreas(handle, { supplierPartyIds: partiesOf(selected), ...window, limit: RECENT_BID_AREA_LIMIT });
      return { asOf, calculationVersion: RECENT_BID_AREAS_CALCULATION_VERSION, window, businesses: selected, ...counted };
    });
  }
}
