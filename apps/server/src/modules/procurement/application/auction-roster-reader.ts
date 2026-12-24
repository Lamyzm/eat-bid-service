/** @module 책임: 회차 명단 읽기의 내부 record와 조회 port 및 무결성 실패를 정의한다. */
import type { Money, ObservedBidRate, Temporal } from "@eatbid/domain";
import type { AuctionId } from "../domain/auction-id";
import type { CodeReferenceRecord } from "./auction-reader";

export interface AuctionRosterQuery {
  readonly auctionId: AuctionId;
  readonly revisionId: bigint | null;
}
export interface RosterSubmissionRecord {
  readonly submissionId: bigint;
  readonly rosterOrdinal: number;
  readonly supplierPartyId: bigint;
  readonly sourceSupplierAccountId: bigint;
  readonly supplierName: string | null;
  readonly amount: Money;
  readonly effectiveAmount: Money | null;
  readonly bidRate: ObservedBidRate;
  readonly rank: number | null;
  readonly submittedAt: Temporal.Instant | null;
  readonly sourceStatus: CodeReferenceRecord;
  readonly withdrawal: CodeReferenceRecord | null;
  /** 이 줄이 고른 예비가격 번호다(원천 코드 그대로). 빈 배열은 "고르지 않음"이 아니라 원천이 번호를 보내지 않은 줄이다. */
  readonly drawNumbers: readonly string[];
}
export interface AuctionRosterRecord {
  readonly auctionId: AuctionId;
  readonly revisionId: bigint;
  /** 읽은 개정본의 개찰 예정 시각이다. 모르면 null이고, 그때는 명단을 열지 않는다. */
  readonly openedAt: Temporal.Instant | null;
  /**
   * 이 공고의 가장 새 개정본의 개찰 예정 시각이다. 개찰이 미뤄진 공고를 옛 개정본 id로 물어 명단을 앞당겨 여는 길을 막으려고 함께 읽는다.
   */
  readonly latestOpenedAt: Temporal.Instant | null;
  readonly rows: readonly RosterSubmissionRecord[];
  readonly sourceRosterSize: number | null;
  readonly observedAt: Temporal.Instant;
  readonly provenance: {
    readonly sourceSystem: string;
    readonly observationId: bigint;
    readonly normalizedRecordId: bigint;
    readonly contentSha256: string;
  };
  readonly award: {
    readonly rosterOrdinal: number;
    readonly amount: Money;
    readonly bidRate: ObservedBidRate;
    readonly secondRate: ObservedBidRate | null;
  } | null;
}
// 예상 행 수와 실제 명단이 다르면 재시도 가능한 DB 장애와 구별하여 결함으로 보고한다.
export class AuctionRosterIntegrityError extends Error {}
export interface AuctionRosterReader {
  find(query: AuctionRosterQuery): Promise<AuctionRosterRecord | null>;
}
