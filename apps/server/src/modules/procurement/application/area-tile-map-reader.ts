/**
 * @module 책임: 공고 지도 칸 지도(`getAreaTileMap`)가 읽는 port — 참가제한지역 코드마다 검토된 칸 배치와, 활성 참가제한지역 mart build의 지난
 * 30일 낙찰 숫자 — 와 그 record를 소유한다.
 *
 * 숫자는 표본 수와 함께 날것으로 온다. 50건 판정은 심화 분석과 같은 `figureOf` 하나가 application에서 붙인다(ADR 0121 결정 2).
 */
import type { CanonicalDecimal } from "@eatbid/domain";

import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { CodeReferenceRecord } from "./auction-reader";
import type { AreaMedianSample } from "./area-market-reader";
import type { AwardPointPeriodBounds } from "./award-points-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

/** 칸 하나의 자리다. 배치 이름은 `packages/db` 칸 배치 seed의 꼴(`eligibility-sido`, `eligibility-sigungu:<시도 전체 코드>`)이다. */
export interface AreaTilePlacementRecord {
  readonly layout: string;
  readonly row: number;
  readonly column: number;
}

/** 참가제한지역 코드 하나와 그 코드가 앉은 칸들이다. 칸이 없으면 `placements`가 비어 있다. */
export interface AreaTileCodeRecord {
  readonly area: CodeReferenceRecord;
  /** 앞 두 자리 + `000`인 시도 `전체` 코드다(이 체계의 소스 형식 사실). */
  readonly wholeSido: boolean;
  readonly placements: readonly AreaTilePlacementRecord[];
}

/** 칸 하나(코드 하나 또는 시도 묶음 하나)의 지난 30일 낙찰 숫자다. */
export interface AreaTileNumbersRecord {
  readonly awardedCount: number;
  readonly participants: AreaMedianSample<CanonicalDecimal>;
  readonly aboveFloorPp: AreaMedianSample<PercentagePointDifference>;
}

export interface AreaTileRecentRead {
  readonly period: AwardPointPeriodBounds;
  /** 코드 id마다 그 코드를 포함한 낙찰 공고의 숫자다. */
  readonly areas: ReadonlyMap<bigint, AreaTileNumbersRecord>;
  /** 시도 `전체` 코드 id마다 시도 안 어느 코드든 포함한 낙찰 공고를 한 번씩 센 숫자다. */
  readonly sidos: ReadonlyMap<bigint, AreaTileNumbersRecord>;
  /** 기간 안 낙찰 공고 수다(한 공고를 한 번). */
  readonly totalAwardedCount: number;
}

export interface AreaTileMapReader {
  /** 활성 참가제한지역 mart build 계보다. 없으면 null이다. */
  activeLineage(): Promise<MartBuildLineage | null>;
  /**
   * 그 build 기준 시각의 KST 날짜까지 거슬러 30일(양끝 포함)의 낙찰 공고 숫자다. 읽는 사이 build가 회수되면 null이다 — 다른 build를 섞지
   * 않는다.
   */
  recentAwarded(buildId: bigint): Promise<AreaTileRecentRead | null>;
  /** 참가제한지역 체계 전체 코드와 그 칸 배치다(코드 순). */
  codes(): Promise<readonly AreaTileCodeRecord[]>;
}
