/**
 * @module 책임: 개찰 하루의 공유 사실 — 그날 공고마다의 회차·명단·낙찰 관측, 공고지역 시도별 수, 지역 코드와 build 계보 — 를 읽는 port와 record를
 * 소유한다. 상태 판정과 공개 여부는 use case(`get-opening-day`)가 정한다.
 */
import type { Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type { LedgerRoundOutcomeFacts } from "../../application/auction-ledger-row";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { SubmittedAmountDeltas } from "./submitted-amount-deltas";

/**
 * 공고 하나의 관측이다. 결과 판정 칸은 장부와 같은 뜻이라 같은 자료형을 쓴다.
 *
 * reader는 공개 여부를 따지지 않고 있는 대로 싣는다. 이 record를 그대로 응답에 옮기면 마감 전 값이 샐 수 있으므로 presenter는 이 자료형을 받지
 * 않는다.
 */
export interface OpeningDayRoundRecord extends LedgerRoundOutcomeFacts {
  readonly auctionAttemptId: bigint;
  readonly auctionRevisionId: bigint;
  /** 공고에 적힌 개찰 **예정** 시각이다. */
  readonly scheduledOpeningAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
  readonly itemLabel: string | null;
  readonly sidoCodeValueId: bigint | null;
  readonly sigunguCodeValueId: bigint | null;
  /** 원천 공고 상태가 `유찰`이다. 유찰 공고는 명단 블록이 없는 때가 많아 명단으로는 알 수 없다. */
  readonly sourceFailed: boolean;
  /** 명단 줄 수다. 0은 0곳이 아니라 명단을 받지 못한 것이고 그때 `rosterObserved`는 거짓이다. */
  readonly bidderCount: number;
  readonly submittedAmountDeltas: SubmittedAmountDeltas;
  /** 원 아래까지 센 하한 금액보다 낮은 금액의 수다. 하한 금액을 모르면 null이다. */
  readonly belowFloorCount: number | null;
  /** eaT가 낸 낙찰 결정과 그 명단 줄의 이름·금액이다. 결정이 없으면 null이다. */
  readonly award: { readonly supplierPartyId: bigint; readonly name: string | null; readonly submittedAmount: Money | null } | null;
}

export interface OpeningDaySidoRecord {
  readonly sido: CodeReferenceRecord;
  readonly shapeKeys: readonly string[];
  readonly count: number;
}

export interface OpeningDayFactsRecord {
  /** 회차 요약 활성 build다. 없으면 null이고 줄도 없다. */
  readonly lineage: MartBuildLineage | null;
  /** 고른 시도와 상관없이 그날 전체를 센다. */
  readonly sidos: readonly OpeningDaySidoRecord[];
  readonly unknownRegionCount: number;
  /** 개찰 예정 시각 순, 같은 시각이면 공고 id 순이다. */
  readonly rounds: readonly OpeningDayRoundRecord[];
  /** 줄의 시도·시군구 코드 이름이다. */
  readonly regions: readonly CodeReferenceRecord[];
}

export interface OpeningDayReader {
  /**
   * 활성 회차 요약 build에서 그날 개찰(예정)인 공고를 읽는다. 격리된 회차와 원천 상태가 `공고취소`인 공고는 뺀다 — 홈의 오늘 전국 개찰 수와 같은
   * 규칙이라 두 화면의 수가 맞는다. 문장 여럿이 같은 시점을 보도록 읽기 스냅샷 하나에서 부른다.
   */
  find(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    /** eaT 공고지역 시도 코드 값 id다. null이면 전국이다. */
    readonly sidoCodeValueId: bigint | null;
    readonly asOf: Temporal.Instant;
  }): Promise<OpeningDayFactsRecord>;
}
