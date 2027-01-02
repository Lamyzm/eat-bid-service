/** @module 책임: 업체 하나가 한 달에 넣은 공고를 결과마다 센 값의 형태를 소유한다(ADR 0163). */
import type { CanonicalDecimal } from "@eatbid/domain";

import type { KstMonth } from "../../../domain/kst-month";

export interface FirmMonthCounts {
  readonly month: KstMonth;
  readonly bidCount: number;
  readonly awardedCount: number;
  readonly belowFloorCount: number;
  /** 공고마다 1을 참여 업체 수로 나눠 더한 값이고 반올림하지 않았다. */
  readonly averageAwardCount: CanonicalDecimal;
}
