/**
 * @module 책임: 참가제한지역 회차 mart(`eligibility_round`) 한 build에서 전국(또는 고른 참가제한지역들) 낙찰 회차의 옅은 점·품목 칸 건수·품목별
 * 달별 가운데를 읽는 port와 record를 소유한다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { KstMonth } from "../domain/kst-month";
import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { AwardPointPeriod, AwardPointPeriodBounds } from "./award-points-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

/**
 * 품목 칸 하나다. 원자는 회차 요약 build의 품목 다리표(`org_round_summary_item`)가 붙인 것이고, `unrestricted`는 회차 요약 행은 있는데 다리 행이
 * 하나도 없는 회차다 — 원문이 주요 품목으로 참가를 제한하지 않은 공고다(#496 댓글 2026-12-16). 회차 요약 행조차 없는 회차는 품목을 말할 재료가
 * 없으므로 어느 칸에도 들지 않는다(unknown을 unrestricted로 바꾸지 않음, AGENTS 3).
 */
export type AwardItemCell =
  | { readonly kind: "atom"; readonly atom: AuctionItemAtom }
  | { readonly kind: "unrestricted" };

/**
 * 품목 거름이다. `cells`는 고른 칸 중 하나라도 걸리는 회차만 남긴다(OR). 원자 없이 `unrestricted`만 있으면 제한 없음 공고만이다.
 * 원자도 제한 없음도 고르지 않은 것은 `all`이다 — 빈 `cells`를 만들지 않는다.
 */
export type NationalAwardItemFilter =
  | { readonly kind: "all" }
  | { readonly kind: "cells"; readonly atoms: readonly AuctionItemAtom[]; readonly unrestricted: boolean };

export interface NationalAwardPointsQuery {
  readonly period: AwardPointPeriod;
  /** 참가제한지역 code value id들. null이면 전국이다. */
  readonly areaCodeValueIds: readonly bigint[] | null;
  readonly itemFilter: NationalAwardItemFilter;
  /** 품목별 달별 가운데를 함께 셀지. 크게 보기에서만 쓰는 opt-in이다. */
  readonly monthly: boolean;
  /** 점 상한. 넘으면 회차 번호 해시 순으로 결정적으로 뽑는다. */
  readonly limit: number;
}

export interface NationalAwardPointRecord {
  readonly openedAt: Temporal.Instant;
  readonly aboveFloorPp: PercentagePointDifference;
}

export interface NationalAwardFacetRecord {
  readonly item: AwardItemCell;
  readonly count: number;
}

export interface NationalAwardMonthlyRecord {
  readonly item: AwardItemCell;
  readonly month: KstMonth;
  readonly medianAboveFloorPp: PercentagePointDifference;
  readonly count: number;
}

export type NationalAwardPointsRead =
  /** 참가제한지역 mart가 아직 한 번도 활성화되지 않았다. 오류가 아니라 파생물이 없는 상태다. */
  | { readonly kind: "no-build" }
  | {
    readonly kind: "read";
    readonly lineage: MartBuildLineage;
    readonly bounds: AwardPointPeriodBounds;
    /** 지금 조건(품목 거름 포함)의 점이다. 상한 안이면 전부, 넘으면 해시 순 표본이며 순서는 정하지 않는다. */
    readonly points: readonly NationalAwardPointRecord[];
    /** 품목 거름만 뺀 조건에서 회차가 하나라도 있는 칸만 온다. 0건 칸 채우기는 application이 한다. */
    readonly facets: readonly NationalAwardFacetRecord[];
    /** `monthly` 요청 때만 배열이다. 건수 0인 달은 줄이 없다. */
    readonly monthly: readonly NationalAwardMonthlyRecord[] | null;
    /** 지금 조건 전체 회차 수다. */
    readonly sampleCount: number;
  };

export interface NationalAwardPointsReader {
  read(query: NationalAwardPointsQuery): Promise<NationalAwardPointsRead>;
}
