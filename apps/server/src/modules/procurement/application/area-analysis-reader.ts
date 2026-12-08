/**
 * @module 책임: 심화 분석이 읽는 사실(참가제한지역 하나 × 하한율 하나의 개찰 회차와 그 명단 업체별 최저 투찰, 지역 코드 참조)의 port와
 * record를 소유한다.
 *
 * 회차 하나 × 업체 하나의 사실은 공고 장부(#307)와 같은 record라 줄 규칙(`auction-ledger-row`)을 그대로 쓴다. 회차를 고르는 길만
 * 지역이다 — 공고 수가 이용권 화면과 같도록 활성 회차 요약 revision에 붙은 참가제한지역 코드 정확 일치로 고른다(AGENTS 6).
 */
import type { BidRate } from "@eatbid/domain";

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
}
