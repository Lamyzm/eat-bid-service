/** @module 책임: 계정이 지금 든 자리와 공고의 참가제한지역을 한 번에 읽는 port를 정의한다(ADR 0155 결정 1·8). */
import type { AccountSeatAreas } from "../domain/notice-seats";

export interface NoticeSeatFacts {
  readonly seats: AccountSeatAreas;
  /** 물은 공고마다 최신 개정본의 참가제한지역 코드다. 코드가 없거나 공고를 찾지 못하면 빈 목록이다. */
  readonly areaCodesByNotice: ReadonlyMap<bigint, readonly string[]>;
}

export interface SeatAreaCatalog {
  readonly seats: AccountSeatAreas;
  /** 참가제한지역 코드 전부다. 목록 조회에 숫자 id로 넘기려고 함께 읽는다(AGENTS 2). */
  readonly areas: readonly { readonly codeValueId: bigint; readonly code: string }[];
}

export interface NoticeSeatReader {
  readNotices(input: { readonly workspaceId: bigint; readonly auctionAttemptIds: readonly bigint[] }): Promise<NoticeSeatFacts>;
  readCatalog(workspaceId: bigint): Promise<SeatAreaCatalog>;
}
