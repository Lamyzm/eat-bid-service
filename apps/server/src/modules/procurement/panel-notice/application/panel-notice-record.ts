/** @module 책임: 패널 공고 기록 use case가 돌려주는 상태별 내부 record의 꼴을 소유한다(#1389). 칸의 뜻은 공개 계약 `MyPanelNoticeV1Response`와 같다. */
import type { Temporal } from "@eatbid/domain";

import type { LedgerOutcome, LedgerValue } from "../../application/auction-ledger-row";
import type { MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { AuctionRecord } from "../../application/auction-reader";
import type { EatbidVerdict } from "./opened-roster";
import type { MyBusinessesOnNotice, PanelRecentYear } from "./panel-notice-extras";
import type { PastAwardRecord } from "./past-awards";

export type BeforeOpening = NonNullable<Extract<MyAuctionOutcomeRecord, { state: "not-opened" }>["beforeOpening"]>;
export type GivenEatbid = BeforeOpening["rows"][number]["eatbid"];
export type OpenedOutcome = Extract<MyAuctionOutcomeRecord, { state: "opened" }>;
type NoValueReason = "floor-rate-excluded" | "not-computed" | "not-offered";
type ValueModel = Extract<GivenEatbid, { kind: "value" }>["modelId"];
/** 마감 뒤에만 고르므로 지금 고른 값(`live`)은 없다. */
export type GivenBasis = Exclude<Extract<GivenEatbid, { kind: "value" }>["basis"], "live">;
type OwnResult = Exclude<OpenedOutcome["rows"][number]["result"], "not-bid" | "roster-pending">;

export interface PastAwardsRecord {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly rows: readonly PastAwardRecord[];
}

export interface PanelNoticeBase {
  readonly asOf: Temporal.Instant;
  readonly auction: AuctionRecord;
  /** 기관이나 하한율을 모르면 null이다. 견줄 기준이 없다. */
  readonly pastAwards: PastAwardsRecord | null;
  readonly roundSummaryBuildId: bigint | null;
  /** 아래 넷은 `include`로 물은 요청에만 있다(#1556). */
  readonly pass?: "active" | "none";
  readonly myBusinesses?: MyBusinessesOnNotice;
  readonly recentYear?: PanelRecentYear;
  /** 품목을 관측하지 못했으면 null이다. */
  readonly itemLabel?: string | null;
}

export type PanelNoticeEatbid =
  | { readonly state: "value"; readonly modelId: ValueModel; readonly value: LedgerValue; readonly basis: GivenBasis }
  | { readonly state: "none"; readonly reason: NoValueReason };

export type PanelNoticeReplayedEatbid =
  | {
    readonly state: "value";
    readonly modelId: ValueModel;
    readonly value: LedgerValue;
    readonly basis: "replay" | GivenBasis;
    readonly verdict: EatbidVerdict | null;
  }
  | { readonly state: "none"; readonly reason: NoValueReason };

export interface PanelNoticeFirm {
  readonly name: string | null;
  readonly value: LedgerValue | null;
}

export interface OpenedPanelNotice {
  readonly outcome: LedgerOutcome["state"];
  readonly floor: LedgerValue | null;
  readonly bidderCount: number;
  readonly belowFloorCount: number | null;
  /** 안 넣은 공고면 null이다. 넣은 값을 읽지 못한 공고는 `value`만 null이다. */
  readonly own: {
    readonly result: OwnResult;
    readonly value: LedgerValue | null;
    readonly place: number | null;
    readonly belowFloor: boolean | null;
  } | null;
  readonly winner: PanelNoticeFirm | null;
  readonly runnerUp: PanelNoticeFirm | null;
  readonly eatbid: PanelNoticeReplayedEatbid;
  readonly replayBuildId: bigint | null;
  /** 값이나 판정에 계정의 다른 사업장과 나눈 값을 썼으면 그 규칙의 판이다(ADR 0142 결정 11). */
  readonly splitRule: string | null;
}

export type MyPanelNoticeRecord =
  | { readonly state: "no-pass" }
  | { readonly state: "auction-not-found" }
  | PanelNoticeBase & { readonly state: "cancelled" | "open" }
  | PanelNoticeBase & {
    readonly state: "waiting";
    readonly rosterExpectedAt: Temporal.Instant | null;
    readonly bid: LedgerValue | null;
    readonly eatbid: PanelNoticeEatbid;
  }
  | PanelNoticeBase & OpenedPanelNotice & { readonly state: "opened" };
