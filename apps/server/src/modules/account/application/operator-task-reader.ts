/**
 * @module 책임: 운영 할 일 가운데 계정·운영 기록이 소유한 사실(새 고객·다시 연락)과, 할 일 줄에 붙이는 고객·업체 설명(이름·마지막 연락·우리 고객)을
 * 읽는 port를 선언한다(ADR 0094 결정 1, admin-ia spec §3, #701).
 *
 * 종류의 판정과 수는 port의 SQL 안에서 끝난다 — 정확한 수와 쪽 자르기를 지키려면 거르기가 저장소에 있어야 한다. use case는 묶기만 한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { OperatorCustomerNameRecord } from "./operator-customer-reader";
import type { OperatorNoteChannelRecord } from "./operator-notes";

/** 한 종류의 쪽이다. `count`는 쪽과 무관한 그 종류 전체 수다. */
export interface OperatorTaskSlice<Row> {
  readonly count: number;
  readonly rows: readonly Row[];
}

export interface OperatorTaskPage {
  readonly offset: number;
  readonly limit: number;
}

export interface NewCustomerTaskRow {
  readonly workspaceId: bigint;
  /** 그 계정이 사업장을 처음 등록한 시각이다(뺀 사업장 포함). */
  readonly registeredAt: Temporal.Instant;
  /** 살아 있는 사업장의 사업자번호가 다른 계정에도 살아 있을 때, 그 다른 계정 수다. */
  readonly sameNumberCustomerCount: number;
}

export type OperatorTaskTargetRecord =
  | { readonly kind: "customer"; readonly workspaceId: bigint }
  | { readonly kind: "firm"; readonly supplierPartyId: bigint };

export interface FollowUpTaskRow {
  readonly target: OperatorTaskTargetRecord;
  readonly nextContactOn: Temporal.PlainDate;
}

/** 마지막 연락이다. 메모는 연락이 아니라 오지 않는다(spec §3). */
export interface OperatorLastContactRecord {
  readonly writtenAt: Temporal.Instant;
  readonly channel: Exclude<OperatorNoteChannelRecord, "memo">;
}

export interface OperatorTaskCustomerRecord {
  readonly name: OperatorCustomerNameRecord;
  readonly lastContact: OperatorLastContactRecord | null;
}

export interface OperatorTaskFirmRecord {
  readonly label: string | null;
  /** 새 고객이 먼저, 그다음 번호 순이다. 상한까지만 오고 전체 수는 `ourCustomerCount`다. */
  readonly ourCustomers: readonly { readonly workspaceId: bigint; readonly name: OperatorCustomerNameRecord }[];
  readonly ourCustomerCount: number;
  readonly lastContact: OperatorLastContactRecord | null;
}

export interface OperatorTaskReader {
  /** 새 고객 판정(`newCustomerCondition`)에 드는 계정이다. 처음 등록 시각이 이른 순이다. */
  newCustomers(page: OperatorTaskPage): Promise<OperatorTaskSlice<NewCustomerTaskRow>>;
  /** 새 고객 전부의 번호다. 지역 정할 사업장과 업체의 우리 고객이 같은 판정을 쓰게 use case가 넘긴다. */
  newCustomerIds(): Promise<readonly bigint[]>;
  /**
   * 대상마다 지금 다시 연락할 날(가장 큰 변경 줄)이 `today`이거나 그 전인 고객·업체다. 날이 오래된 순이다.
   * 지금은 고객 줄만 싣는다. 업체 줄은 업체 한 곳 화면과 `영업 안 함` 거르기(spec §4 순서 5)와 함께 켠다 — 그 전에는 줄을 눌러도 날을 풀 곳이 없다(#701).
   */
  followUps(today: Temporal.PlainDate, page: OperatorTaskPage): Promise<OperatorTaskSlice<FollowUpTaskRow>>;
  describeCustomers(workspaceIds: readonly bigint[]): Promise<ReadonlyMap<bigint, OperatorTaskCustomerRecord>>;
  /**
   * 업체마다 상호·마지막 연락과 `우리 고객`이다. 우리 고객은 그 업체 사업자번호를 빼지 않은 사업장으로 등록한 계정 가운데
   * `countedWorkspaceIds`(세는 고객)에 든 계정이다 — 세는 고객의 이용권 판정은 entitlement가 하므로 use case가 넘긴다.
   */
  describeFirms(
    supplierPartyIds: readonly bigint[],
    countedWorkspaceIds: readonly bigint[],
    ourCustomerLimit: number,
  ): Promise<ReadonlyMap<bigint, OperatorTaskFirmRecord>>;
}
