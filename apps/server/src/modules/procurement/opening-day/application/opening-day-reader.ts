/**
 * @module 책임: 개찰 하루의 공유 사실 — 그날 공고마다의 회차·명단·낙찰 관측, 상태를 셀 공고 묶음, 지역 코드와 build 계보 — 를 읽는 port와 record를
 * 소유한다. 상태 판정과 공개 여부는 use case(`get-opening-day`)가 정한다.
 */
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { FloorGapPoints } from "./floor-gap-points";
import type { OpeningDayStateFacts } from "./opening-day-state";

/**
 * 공고 하나의 관측이다. reader는 공개 여부를 따지지 않고 있는 대로 싣는다. 이 record를 그대로 응답에 옮기면 마감 전 값이 샐 수 있으므로 presenter는
 * 이 자료형을 받지 않는다.
 */
export interface OpeningDayRoundRecord extends OpeningDayStateFacts {
  readonly auctionAttemptId: bigint;
  readonly organizationLabel: string | null;
  readonly title: string | null;
  readonly itemLabel: string | null;
  readonly sidoCodeValueId: bigint | null;
  readonly sigunguCodeValueId: bigint | null;
  readonly baseAmount: Money;
  readonly floorRate: BidRate | null;
  /** 하한의 기초금액 대비 %다. 회차 요약이 장부 `floor`와 같은 식으로 셈해 둔 값이고, 옮길 수 없는 공고는 null이다. */
  readonly floorBaseRate: BaseRelativeBidRate | null;
  /** 명단 줄 수다. 0은 0곳이 아니라 명단을 받지 못한 것이고 그때 `rosterObserved`는 거짓이다. */
  readonly bidderCount: number;
  readonly unobservedAmountCount: number;
  /** 원 아래까지 센 하한 금액보다 낮은 금액의 수다. 하한 금액을 모르면 null이다. */
  readonly belowFloorCount: number | null;
  /** 낙찰이고 `floorBaseRate`가 있는 공고에만 점이 있다. */
  readonly submittedPoints: OpeningDayPoints;
  /** 낙찰 줄의 업체 이름과, 회차 요약이 투찰률에서 환산해 둔 기초금액 대비 %다. 낙찰 결정이 없거나 관측하지 못했으면 null이다. */
  readonly awardName: string | null;
  readonly awardBaseRate: BaseRelativeBidRate | null;
  /** 낙찰 줄에 적힌 금액이다. 명단이 금액을 주지 않았으면 null이다. */
  readonly awardAmount: Money | null;
}

/** 하한과 같은 금액은 `aboveFloor`의 거리 0이다. */
export interface OpeningDayPoints {
  readonly aboveFloor: FloorGapPoints;
  readonly belowFloor: FloorGapPoints;
}

/** 시도와 상태 관측이 모두 같은 공고의 수다. 줄을 모두 읽지 않고 상태별 건수를 세는 데 쓴다. */
export interface OpeningDayGroupRecord extends OpeningDayStateFacts {
  readonly sidoCodeValueId: bigint | null;
  readonly count: number;
}

export interface OpeningDayFactsRecord {
  /** 회차 요약 활성 build다. 없으면 null이고 줄도 없다. */
  readonly lineage: MartBuildLineage | null;
  /** 고른 시도와 상관없이 그날 전체다. */
  readonly groups: readonly OpeningDayGroupRecord[];
  /** 개찰 예정 시각 순, 같은 시각이면 공고 id 순이다. */
  readonly rounds: readonly OpeningDayRoundRecord[];
  /** 묶음의 시도와 줄의 시군구 코드 이름이다. */
  readonly regions: readonly CodeReferenceRecord[];
}

export interface OpeningDayReader {
  /**
   * 회차 요약(활성 build와 그 뒤 수집, ADR 0140)에서 그날 개찰(예정)인 공고를 읽는다. 격리된 회차와 원천 상태가 `공고취소`인 공고는 뺀다 — 홈의 오늘 전국 개찰 수와 같은
   * 규칙이라 두 화면의 수가 맞는다. 문장 여럿이 같은 시점을 보도록 읽기 스냅샷 하나에서 부른다.
   */
  find(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    /** eaT 공고지역 시도 코드 값 id다. null이면 전국이다. 줄만 좁히고 묶음은 좁히지 않는다. */
    readonly sidoCodeValueId: bigint | null;
  }): Promise<OpeningDayFactsRecord>;
}
