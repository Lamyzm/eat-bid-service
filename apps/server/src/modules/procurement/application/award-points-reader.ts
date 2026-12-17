/**
 * @module 책임: 참가제한지역 회차 mart(`eligibility_round`) 한 build에서 지역 하나 또는 구매기관 하나의 낙찰 점과 조건 칸마다의 건수를 읽는
 * port와 record를 소유한다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { KstDate } from "../domain/kst-day";
import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { MartBuildLineage } from "./mart-build-lineage";

export type AwardPointPeriod = "12m" | "6m";

/** 기간 하나의 KST 날짜 경계다(둘 다 포함). build 기준 시각의 날짜까지 거슬러 N달이며 지역 요약과 같은 식이다. */
export interface AwardPointPeriodBounds {
  readonly fromKst: KstDate;
  readonly throughKst: KstDate;
}

export interface AwardPointRecord {
  readonly auctionAttemptId: bigint;
  readonly organizationId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly aboveFloorPp: PercentagePointDifference;
  readonly baseAmount: Money | null;
  readonly floorRate: BidRate | null;
}

/** 거름 하나의 기준 값과 켜짐이다. 꺼진 거름도 "켜면 남는 건수"를 세려고 기준 값을 받는다. */
export interface AwardPointToggle<Value> {
  readonly value: Value;
  readonly applied: boolean;
}

/**
 * 점을 모으는 범위다. 지역은 공고 상세(같은 참가제한지역), 기관은 학교 상세(그 학교의 공고)가 쓴다(#931·#933). 한 공고가 여러 지역에
 * 열리면 mart에 지역마다 줄이 있으므로 기관 범위에서도 공고 하나가 한 점·한 건이다.
 */
export type AwardPointsScope =
  | { readonly kind: "area"; readonly areaCodeValueId: bigint }
  | { readonly kind: "organization"; readonly organizationId: bigint };

export interface AwardPointsQuery {
  readonly scope: AwardPointsScope;
  readonly period: AwardPointPeriod;
  readonly floorRate: AwardPointToggle<BidRate> | null;
  readonly baseAmount: AwardPointToggle<{ readonly min: Money; readonly max: Money }> | null;
  readonly limit: number;
}

/**
 * 건수는 모두 같은 build·같은 지역의 낙찰 회차(하한선 위 %p를 아는 회차)를 센다. `periods`는 거름을 지금 그대로 둔 기간마다의 수,
 * `floorRateToggled`·`baseAmountToggled`는 그 거름 하나만 뒤집은 수다(거름이 없으면 null).
 */
export interface AwardPointCounts {
  readonly periods: Readonly<Record<AwardPointPeriod, number>>;
  readonly floorRateToggled: number | null;
  readonly baseAmountToggled: number | null;
}

export type AwardPointsRead =
  /** 범위의 지역이 eaT 참가제한지역 코드값이 아니거나 기관이 없다. */
  | { readonly kind: "scope-not-found" }
  /** 참가제한지역 mart가 아직 한 번도 활성화되지 않았다. 오류가 아니라 파생물이 없는 상태다. */
  | { readonly kind: "no-build" }
  | {
    readonly kind: "read";
    readonly lineage: MartBuildLineage;
    readonly bounds: Readonly<Record<AwardPointPeriod, AwardPointPeriodBounds>>;
    /** 고른 기간·켜진 거름의 점, 개찰 늦은 순 `limit`개까지다. */
    readonly points: readonly AwardPointRecord[];
    readonly counts: AwardPointCounts;
  };

export interface AwardPointsReader {
  read(query: AwardPointsQuery): Promise<AwardPointsRead>;
}
