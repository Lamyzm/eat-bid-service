/**
 * @module 책임: 워크스페이스 등록 사업장마다 넣을 공고를 고를 eaT 참가제한지역과 그 출처(지난 투찰·운영자·없음)를 읽는 port와 record를
 * 정의한다(#222 사용자 결정, #419).
 *
 * 관심 지역(사용자가 고른 둘러보기 지역)을 대신한다. 지역은 사용자가 정하지 않는다 — 사업장이 실제로 받은 참가제한지역이 그 사업장이
 * 넣을 수 있는 시장이고, 기록이 없을 때만 운영자가 정한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { CodeReferenceRecord } from "./auction-reader";

/**
 * 지역의 출처다. 지난 투찰이 있으면 운영자 값은 읽지 않는다 — 관측이 운영자가 적은 값보다 앞선다. 둘 다 없으면 `unset`이고
 * 지역을 추측해 채우지 않는다(AGENTS 3).
 */
export type BusinessAreaSource = "past-bids" | "operator" | "unset";

export interface BusinessAreaRecord {
  readonly registeredBusinessId: bigint;
  readonly source: BusinessAreaSource;
  /** `unset`이면 비어 있다. 코드 순이다. */
  readonly areas: readonly CodeReferenceRecord[];
  /**
   * `past-bids`일 때 `areas` 가운데 참가제한지역이 그 코드 하나뿐인 공고에 넣은 적이 있는 코드다. 넣을 공고 판정은 쓰지 않고, 학교
   * 그림의 "내 시군구"만 쓴다(`ledger-business-area.ts`). 여러 지역이 함께 붙은 공고에 넣었다고 그 지역 전부가 내 시장은 아니다.
   */
  readonly soleAreaIds?: readonly bigint[];
}

/** 지난 투찰을 세는 개찰 시각 창이다. 양끝은 use case가 주입된 clock으로 정한다(AGENTS 17). */
export interface BusinessAreaWindow {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export interface BusinessAreaReader {
  /**
   * 활성 등록 사업장마다 한 줄을 등록 순서로 낸다. 지난 투찰의 지역은 창 안에서 넣은 회차마다 최신 개정본 하나의 참가제한지역 코드다
   * — 하한율을 가리지 않는다. 참가 자격은 하한율과 무관하기 때문이다. 사업자번호가 업체 하나로 정확히 이어지지 않으면 지난 투찰이
   * 없는 것과 같다.
   */
  read(workspaceId: bigint, window: BusinessAreaWindow): Promise<readonly BusinessAreaRecord[]>;
}
