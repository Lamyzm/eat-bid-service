/**
 * @module 책임: 결과 화면 `내 지역 다른 공고`가 읽는 사실 — 사업장 지역 회차 중 계정이 넣지 않은 회차의 업체 축 없는 회차 사실, 그 회차들의
 * 참가제한지역, 사업장 지역 코드의 사용 여부 — 의 port와 record를 정의한다.
 *
 * 회차 사실은 장부와 같은 SQL 조각(`ledgerRoundsCte` + `roundFactOf`)이 센다(ADR 0106 결정 5). mart 지역 숫자와 섞지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";

export interface AreaAwardRoundRecord {
  /** 업체 칸 없는 회차 사실이다. 낙찰 판정에 드는 칸만 싣고 낙찰 업체 후보는 `findRoundWinners`가 쪽마다 읽는다. */
  readonly round: Omit<AuctionLedgerFactRecord, "supplierPartyId" | "winnerParty">;
}

export interface AreaRoundWinnerRecord {
  /** 장부 규칙이 고른 낙찰 업체 후보다. 같은 값을 둘 이상이 내 가릴 수 없으면 null이다. */
  readonly winner: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  /** 명단의 업체 수다(한 업체의 여러 줄은 하나). */
  readonly participantCount: number;
}

export interface AreaAwardRoundQuery extends AuctionLedgerWindow {
  /** 고른 사업장들의 참가제한지역이다. 이 코드를 하나라도 포함한 회차다(ADR 0089 넣을 공고 목록 규칙). */
  readonly areaIds: readonly bigint[];
  /** 계정의 업체다. 이 업체들의 투찰이 회차 요약 revision 명단에 있는 회차는 뺀다 — 장부의 `내 공고`와 같은 정의다. */
  readonly supplierPartyIds: readonly bigint[];
  /** 계정의 사업장이다. 확장이 이 사업장들의 투찰 금액을 관측한 회차도 뺀다 — 명단이 늦어도 넣은 공고다. */
  readonly registeredBusinessIds: readonly bigint[];
}

export interface AreaUseRecord {
  readonly area: CodeReferenceRecord;
  readonly inUse: boolean;
}

/**
 * 회차는 회차 요약(활성 build와 그 뒤 수집, ADR 0140)에서 고르고, 격리·개찰 시각 없음·명단 미관측 회차는 읽지 않는다. 낙찰 판정은 use case가
 * 장부 규칙으로 한다. 한 읽기 스냅샷에서 부른다 — 쪽 줄의 지역과 목록이 다른 build를 보면 안 된다.
 */
export interface AreaAwardsReader {
  findRounds(snapshot: TransactionHandle, query: AreaAwardRoundQuery): Promise<readonly AreaAwardRoundRecord[]>;
  /**
   * 보이는 쪽 회차의 낙찰 업체 후보와 참여 수다. 명단을 회차마다 다시 훑는 칸이라 목록 전부가 아니라 한 쪽만 읽는다. `findRounds`와 같은
   * 창·스냅샷으로 부른다. 없는 회차는 map에 없다.
   */
  findRoundWinners(
    snapshot: TransactionHandle,
    query: AreaAwardRoundQuery & { readonly auctionAttemptIds: readonly bigint[] },
  ): Promise<ReadonlyMap<bigint, AreaRoundWinnerRecord>>;
  /** 회차마다 회차 요약이 고른 개정본의 참가제한지역 코드 전부다(코드 순). 관측이 없으면 빈 목록이다. */
  findRoundAreas(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, readonly CodeReferenceRecord[]>>;
  /**
   * 코드마다 라벨과 사용 여부다. eaT 체계가 유효기간을 주지 않아(운영 `valid_to` 전부 비어 있음) 이 시각 뒤에 공고된 revision에 관측됐는지로
   * 가린다. 입력 순서를 지킨다.
   */
  findAreaUse(snapshot: TransactionHandle, input: { readonly areaIds: readonly bigint[]; readonly usedSince: Temporal.Instant }): Promise<readonly AreaUseRecord[]>;
}
