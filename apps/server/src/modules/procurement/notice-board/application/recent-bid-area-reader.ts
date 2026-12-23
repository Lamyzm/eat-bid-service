/**
 * @module 책임: 최근 넣은 지역이 읽는 사실 — 업체들이 창 안에 넣은 공고를 참가제한지역마다 센 서로 다른 공고 수와 그 수를 낸 mart build 계보 — 의
 * port와 record를 정의한다(#1246).
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

export interface RecentBidAreaRecord {
  readonly area: CodeReferenceRecord;
  /** 그 지역에 열린 공고 가운데 업체들이 넣은 서로 다른 공고 수다. 공고 하나가 지역 여럿이면 지역마다 1이다. */
  readonly count: number;
}

export interface RecentBidAreasRecord {
  readonly areas: readonly RecentBidAreaRecord[];
  /** 넣은 공고를 고른 업체 회차 mart build다. 활성 build가 없으면 null이고 그때 `areas`는 비어 있다. */
  readonly firmRoundLineage: MartBuildLineage | null;
  /** 공고의 참가제한지역을 읽은 참가제한지역 회차 mart build다. */
  readonly eligibilityRoundLineage: MartBuildLineage | null;
}

export interface RecentBidAreaReader {
  /**
   * 업체들이 `[openedFrom, openedBefore)` 개찰 명단에 낸 공고를 참가제한지역마다 센다. 많은 순(같으면 코드 순) 앞 `limit`개다. 소유 판정과 같은
   * 스냅샷에서 부른다.
   */
  countAreas(snapshot: TransactionHandle, input: {
    readonly supplierPartyIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
    readonly limit: number;
  }): Promise<RecentBidAreasRecord>;
}
