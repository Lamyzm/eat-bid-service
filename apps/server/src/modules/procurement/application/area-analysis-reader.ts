/**
 * @module 책임: 심화 분석이 읽는 사실(참가제한지역 하나 × 하한율 하나의 개찰 회차와 그 명단 업체별 최저 투찰, 지역 코드 참조)의 port와
 * record를 소유한다.
 *
 * 회차 하나 × 업체 하나의 사실은 공고 장부(#307)와 같은 record라 줄 규칙(`auction-ledger-row`)을 그대로 쓴다. 회차를 고르는 길만
 * 지역이다 — 공고 수가 이용권 화면과 같도록 활성 회차 요약 revision에 붙은 참가제한지역 코드 정확 일치로 고른다(AGENTS 6).
 */
import type { BidRate, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";

/** 참가제한지역 코드 하나의 참조다. 정체성은 `codeValueId`이고 라벨은 관측 증거일 뿐이다(AGENTS 2). */
export interface EligibilityAreaRecord {
  readonly codeValueId: bigint;
  readonly code: string;
  readonly scheme: string;
  readonly label: string | null;
}

/** 이 업체가 넣은 지역 하나다. */
export interface SubmittedAreaRecord {
  readonly area: EligibilityAreaRecord;
  readonly submitted: number;
  /**
   * 시도 `전체` 코드인가. 이 체계의 소스 형식 사실(`앞 두 자리 + 000`)로 SQL이 정한다. 기본 지역을 고를 때만 읽는다 — `전체` 코드는
   * 거의 모든 공고에 함께 붙어 고르면 지역이 아니라 시도가 된다.
   */
  readonly sidoWide: boolean;
}

/**
 * 지역 회차 하나 × 명단 업체 하나의 사실이다. 명단에 아무도 없는 회차는 `supplierPartyId`가 null인 한 줄로 온다 — 그 회차도 지역
 * 공고 수에 들어가야 한다. 업체 줄이면 `ownBidCount`가 1 이상이다.
 */
export interface AreaAnalysisFactRecord extends Omit<AuctionLedgerFactRecord, "supplierPartyId"> {
  readonly supplierPartyId: bigint | null;
  /** eaT 명단에서 관측한 업체명이다. 화면 이름일 뿐 키가 아니다. */
  readonly supplierLabel: string | null;
}

export interface AreaAnalysisScope extends AuctionLedgerWindow {
  readonly eligibilityAreaId: bigint;
  readonly floorRate: BidRate;
}

/** 지역 하나의 회차 수와 참여 업체 수 가운데 값이다. 가운데 값은 명단이 관측되고 한 곳 이상이 넣은 회차로만 센다(AGENTS 3). */
export interface AreaParticipationRecord {
  readonly rounds: number;
  readonly rosterRounds: number;
  readonly medianParticipants: number | null;
}

/** 같은 시도의 시군구 지역 하나와 그 회차 수다. 회차가 한 건 이상인 지역만 온다. */
export interface SidoAreaCountRecord {
  readonly codeValueId: bigint;
  readonly rounds: number;
}

/** 지역의 마감 전 공고 하나다. */
export interface AreaOpenAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
  readonly closesAt: Temporal.Instant | null;
}

/** 한 읽기 스냅샷에서 부른다. 지역 고르기와 회차 사실이 다른 build를 보면 고른 지역과 실린 공고가 어긋난다. */
export interface AreaAnalysisReader {
  /** 참가제한지역 체계의 코드만 찾는다. 다른 체계의 id면 null이다(AGENTS 6). */
  findArea(snapshot: TransactionHandle, eligibilityAreaId: bigint): Promise<EligibilityAreaRecord | null>;
  /**
   * 이 업체가 창 안에 넣은 그 하한율 회차에 붙은 참가제한지역과 넣은 회차 수다. 넣은 수 많은 순, 같으면 코드 id 순이다. 넣은 회차가
   * 없으면 비어 있다. 상한(`limit`)까지만 읽는다.
   */
  submittedAreas(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyId: bigint;
    readonly floorRate: BidRate;
    readonly limit: number;
  }): Promise<readonly SubmittedAreaRecord[]>;
  /** 지역 회차의 명단 업체마다 한 줄이다. 순서는 개찰 시각·회차·업체 순이다. */
  findFacts(snapshot: TransactionHandle, scope: AreaAnalysisScope): Promise<readonly AreaAnalysisFactRecord[]>;
  /** 지역 하나의 회차 수와 참여 수 가운데 값이다. `findFacts`와 같은 회차 고르기다 — 견주기 지역처럼 줄이 필요 없을 때 쓴다. */
  participation(snapshot: TransactionHandle, scope: AreaAnalysisScope): Promise<AreaParticipationRecord>;
  /**
   * 코드 앞 두 자리가 `sidoPrefix`인 시군구 지역(시도 `전체` 코드 제외)마다 회차 수다. `findFacts`와 같은 회차 고르기다. 앞 두 자리는
   * 이 체계의 소스 형식 사실이고 행정 시도 코드와 같다고 보지 않는다(AGENTS 6).
   */
  sidoAreaCounts(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly sidoPrefix: string;
    readonly floorRate: BidRate;
  }): Promise<readonly SidoAreaCountRecord[]>;
  /**
   * 이 지역 코드가 붙은 지금 열린 공고다(마감 이른 순, 상한까지). 열림의 정의는 넣을 공고 목록과 같다. 하한율이 같은 공고만이다.
   */
  openAuctions(snapshot: TransactionHandle, input: {
    readonly eligibilityAreaId: bigint;
    readonly floorRate: BidRate;
    readonly asOf: Temporal.Instant;
    readonly limit: number;
  }): Promise<{ readonly totalCount: number; readonly rows: readonly AreaOpenAuctionRecord[] }>;
}
