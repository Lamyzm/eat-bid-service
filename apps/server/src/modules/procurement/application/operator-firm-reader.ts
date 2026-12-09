/**
 * @module 책임: 운영자가 업체를 이름·사업자번호로 찾고, 고른 업체 하나의 정체성과 맞춤 창의 하한 90 공고 지역을 읽는 port와 그
 * record를 정의한다(#251).
 *
 * 공고 조회·맞춤 시장 port와 나눈 이유는 묻는 단위가 업체라서다. 둘러보기는 이 port로 업체의 지역을 정한 뒤 목록과 맞춤은 기존
 * port에 그대로 맡긴다 — 둘러보기만의 계산을 따로 두지 않는다.
 */
import type { BidRate, Temporal } from "@eatbid/domain";

import type { CodeReferenceRecord } from "./auction-reader";

/** 업체 하나다. 정체성은 숫자 id이고, 이름과 번호는 사람이 알아보는 관측이다(AGENTS 2). */
export interface OperatorFirmRecord {
  readonly supplierPartyId: bigint;
  /** eaT 명단에서 가장 최근에 관측한 업체명이다. `canonical_name`은 비어 있다. */
  readonly supplierLabel: string | null;
  /** 관측 사업자번호를 열 자리 숫자로 정규화한 값이다. 정규화하지 못하면 null이다. */
  readonly businessNumber: string | null;
}

export interface FirmMarketAreaRecord {
  readonly area: CodeReferenceRecord;
  /** 이 지역 코드가 붙은 공고 수다. 한 공고가 지역 코드를 여럿 가질 수 있어 합이 `rounds`보다 클 수 있다. */
  readonly rounds: number;
}

/** 업체가 창 안에서 넣은 그 하한율 공고 수와, 그 공고들의 eaT 참가제한지역 코드다. 공고가 많은 지역부터다. */
export interface FirmMarketRecord {
  readonly rounds: number;
  readonly areas: readonly FirmMarketAreaRecord[];
}

export interface OperatorFirmMarketRecord extends OperatorFirmRecord {
  readonly market: FirmMarketRecord;
}

/**
 * 검색 후보다. 같은 이름의 업체를 가르는 재료는 가장 최근에 오른 명단 한 줄에서만 읽는다 — 후보마다 석 달 명단을 세면 큰 업체
 * 스무 곳에서 캐시가 빈 첫 조회가 17초다(2026-12-05 운영 측정).
 */
export interface OperatorFirmCandidateRecord extends OperatorFirmRecord {
  /** 이름이 관측된 가장 최근 명단의 개찰 시각이다. 그런 명단이 없으면 null이다. */
  readonly lastOpenedAt: Temporal.Instant | null;
  /** 그 명단이 가리킨 개정본의 eaT 참가제한지역이다. 명단이 없거나 제한지역이 관측되지 않았으면 null이다. */
  readonly latestAreas: readonly CodeReferenceRecord[] | null;
}

/** 맞춤과 같은 창과 하한율이다. 창의 양끝은 use case가 주입된 clock으로 정한다(AGENTS 17). */
export interface FirmMarketWindow {
  readonly floorRate: BidRate;
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

/** 숫자만 남긴 사업자번호 앞부분이거나, 업체명 일부다. 어느 쪽인지는 use case가 가린다. */
export type FirmSearchTerm =
  | { readonly kind: "business-number"; readonly digits: string }
  | { readonly kind: "name"; readonly text: string };

export interface FirmSearchQuery {
  readonly term: FirmSearchTerm;
  /**
   * 이름 검색이 업체마다 최근 이름을 찾을 때 거슬러 올라가는 한계다. 명단 표가 수천만 행이라 한계 없이 찾으면 웹 예산을 넘는다.
   * 이보다 오래 넣지 않은 업체는 사업자번호로 찾는다.
   */
  readonly labelSince: Temporal.Instant;
  readonly limit: number;
}

export interface OperatorFirmReader {
  /** 이름이나 번호가 정확히 같은 업체를 먼저, 그다음 가장 최근에 명단에 오른 업체부터 `limit`개를 낸다. */
  search(query: FirmSearchQuery): Promise<readonly OperatorFirmCandidateRecord[]>;
  /** 업체가 없으면 null이다. 창 안에 넣은 공고가 없으면 `market.rounds`가 0이고 지역이 빈다. */
  read(supplierPartyId: bigint, market: FirmMarketWindow): Promise<OperatorFirmMarketRecord | null>;
  /** 업체 하나의 정체성만이다. 없으면 null이다. 성적 장부(#403)처럼 맞춤 창 지역이 필요 없는 조회가 쓴다. */
  identify(supplierPartyId: bigint): Promise<OperatorFirmRecord | null>;
}
