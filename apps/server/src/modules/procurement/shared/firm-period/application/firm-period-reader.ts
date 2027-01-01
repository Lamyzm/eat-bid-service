/** @module 책임: 업체마다 미리 센 12달 합계를 읽는 port와 그 record 형태를 소유한다(ADR 0157). 계정 모듈의 기능이 이 port로만 합계를 읽는다. */
import type { CanonicalDecimal } from "@eatbid/domain";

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

export interface FirmPeriodReader {
  /** 활성 build가 없거나 그 build가 아직 업체를 세지 않던 때의 것이면 null이다. */
  readBuild(transaction: TransactionHandle): Promise<FirmPeriodBuildRecord | null>;
}
