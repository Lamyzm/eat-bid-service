/** @module 책임: 운영자 업체 목록 use case가 `app`에서 읽고 쓰는 저장 port와 그 record 형태를 소유한다(ADR 0157). */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";
import type { FirmListRule } from "../domain/firm-standing";

export interface FirmListRuleRecord extends FirmListRule {
  readonly changedAt: Temporal.Instant;
}

export interface FirmListStore {
  /** 마지막에 적은 기준이다. 적은 적이 없으면 null이다. */
  currentRule(transaction: TransactionHandle): Promise<FirmListRuleRecord | null>;
  /** 이 계정들이 사업장으로 등록한 업체다. 사업자번호로 대조하므로 같은 번호의 업체가 둘이면 둘 다 든다. */
  supplierPartiesOf(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<ReadonlySet<bigint>>;
  /** 지금 `전화하지 않을 업체`로 켜 둔 업체다. */
  declinedSupplierParties(transaction: TransactionHandle): Promise<ReadonlySet<bigint>>;
  /** 지금 계정이 하나라도 든 자리다. */
  occupiedSeats(transaction: TransactionHandle): Promise<readonly { readonly areaCodeValueId: bigint; readonly item: AuctionItemAtom }[]>;
  /** 지역 코드 순이다. */
  describeAreas(transaction: TransactionHandle, codeValueIds: readonly bigint[]): Promise<readonly CodeReferenceRecord[]>;
  addRule(
    transaction: TransactionHandle,
    input: { readonly rule: FirmListRule; readonly at: Temporal.Instant; readonly actorPrincipalId: bigint },
  ): Promise<void>;
}
