/** @module 책임: 업체마다 미리 센 12달 합계를 읽는 port와 그 record 형태를 소유한다(ADR 0157). 계정 모듈의 기능이 이 port로만 합계를 읽는다. */
import type { CanonicalDecimal, Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { MartBuildLineage } from "../../../application/mart-build-lineage";
import type { KstDate } from "../../../domain/kst-day";
import type { FirmPeriodTotals } from "../domain/firm-period-totals";

/** 활성 build 하나가 센 업체들이다. 기간과 높은 투찰 배수는 build마다 하나라 업체 줄이 아니라 여기에 한 번만 둔다. */
export interface FirmPeriodBuildRecord {
  readonly lineage: MartBuildLineage;
  readonly fromKst: KstDate;
  readonly throughKst: KstDate;
  readonly highBidFloorMultiplier: CanonicalDecimal | null;
  /** 투찰이 많은 순이다. */
  readonly firms: readonly FirmPeriodTotals[];
}

/** 낙찰 업체 바로 다음으로 낮은 값을 넣은 공고 가운데 기초금액 대비 비율이 낙찰값과 가장 가까웠던 하나다. 낙찰 업체와 같은 금액을 넣은 공고는 들지 않는다. */
export interface ClosestNextRankRecord {
  readonly auctionAttemptId: bigint;
  readonly openedOn: KstDate;
  readonly organizationLabel: string | null;
  readonly gapAmount: Money;
}

export interface FirmPeriodReader {
  /**
   * 활성 build가 없거나 그 build가 아직 업체를 세지 않던 때의 것이면 null이다. 업체를 적으면 그 업체들만 읽고, 그 가운데 합계가 있는 업체가 없어도
   * null이다.
   */
  readBuild(transaction: TransactionHandle, supplierPartyIds?: readonly bigint[]): Promise<FirmPeriodBuildRecord | null>;
  /** 합계를 센 build와 기간 안에서 찾는다. 바로 다음 순위였던 공고가 없거나 두 금액을 모두 아는 공고가 없으면 null이다. */
  closestNextRank(
    transaction: TransactionHandle,
    supplierPartyId: bigint,
    build: Pick<FirmPeriodBuildRecord, "lineage" | "fromKst" | "throughKst">,
  ): Promise<ClosestNextRankRecord | null>;
}
