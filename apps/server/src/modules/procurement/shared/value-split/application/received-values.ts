/**
 * @module 책임: 공고 하나에서 계정의 사업장이 마감 전에 배정받은 eatbid 값을 기록에서 찾는다(ADR 0142, #1416). 유찰된 공고의 상세가 이 값을 보인다.
 *
 * 배정받지 않은 사업장은 원래 받을 값을 그대로 보인다(ADR 0142 결정 3). 나누기 스위치가 꺼져 있으면 기록을 읽지 않는다.
 */
import type { Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import type { LedgerEatbid } from "../../../application/auction-ledger-row";
import { cellValueOf, receivedIn } from "./received-cells";
import { toldVersionOf } from "./value-split-record";
import type { ValueSplitStore } from "./value-split-store";

/** 사업장 하나가 받은 값이다. `computed`는 업체마다 따로 계산한 값이다. */
export type ReceivedValueOf = (registeredBusinessId: bigint, baseAmount: Money, computed: LedgerEatbid) => LedgerEatbid;

export class ReceivedValues {
  constructor(private readonly split: {
    readonly businesses: Pick<RegisteredBusinessReader, "list">;
    readonly store: Pick<ValueSplitStore, "read">;
  } | null) {}

  /** 부르는 쪽의 스냅샷 안에서 읽는다. 따로 읽으면 결과와 기록의 시점이 어긋난다. */
  async read(transaction: TransactionHandle, input: { readonly workspaceId: bigint; readonly auctionAttemptId: bigint }): Promise<ReceivedValueOf> {
    if (this.split === null) return (_business, _baseAmount, computed) => computed;
    const { workspaceId, auctionAttemptId } = input;
    const businesses = await this.split.businesses.list(transaction, workspaceId);
    // 다른 계정의 기록은 이 계정에 보인 값이 아니라 묻지 않는다.
    const state = await this.split.store.read(transaction, { workspaceId, auctionAttemptIds: [auctionAttemptId], businessNumbers: [] });
    const numbers = new Map(businesses.map((business) => [business.registeredBusinessId, new Set([business.businessNumber])]));
    const received = receivedIn(state);
    return (registeredBusinessId, baseAmount, computed) => {
      if (computed.state === "none" && computed.reason === "outside-pass") return computed;
      const { recorded, last } = received(numbers.get(registeredBusinessId) ?? new Set(), auctionAttemptId, baseAmount);
      const assignment = recorded ?? last;
      return assignment === null ? computed : { state: "value", value: cellValueOf(assignment.cell, baseAmount), modelVersion: toldVersionOf(assignment) };
    };
  }
}
