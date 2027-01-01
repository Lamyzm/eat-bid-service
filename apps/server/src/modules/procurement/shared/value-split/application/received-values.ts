/**
 * @module 책임: 공고 하나에서 계정의 사업장이 마감 전에 받은 번호의 값을 찾는다(ADR 0148 결정 3·7, #1571). 유찰된 공고의 상세가 이 값을 보인다.
 *
 * 번호를 받지 않은 사업장은 부르는 쪽이 넘긴 값을 그대로 보인다. 공고 상세는 화면 장부에 남은 값을 넘긴다(#1617). 번호표 스위치가 꺼져 있으면 번호를 읽지 않는다.
 */
import type { Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import type { LedgerEatbid } from "../../../application/auction-ledger-row";
import { cellValueOf } from "./cell-value";
import { latestByNumber } from "./given-tickets";
import type { TicketStore } from "./ticket-store";

/** 사업장 하나가 받은 값이다. `otherwise`는 번호가 없을 때 쓸 값이고, 이용권 밖이면 번호가 있어도 그대로 준다. */
export type ReceivedValueOf = (registeredBusinessId: bigint, baseAmount: Money, otherwise: LedgerEatbid) => LedgerEatbid;

export class ReceivedValues {
  constructor(private readonly split: {
    readonly businesses: Pick<RegisteredBusinessReader, "list">;
    readonly tickets: Pick<TicketStore, "readTickets">;
  } | null) {}

  /** 부르는 쪽의 스냅샷 안에서 읽는다. 따로 읽으면 결과와 번호의 시점이 어긋난다. */
  async read(transaction: TransactionHandle, input: { readonly workspaceId: bigint; readonly auctionAttemptId: bigint }): Promise<ReceivedValueOf> {
    if (this.split === null) return (_business, _baseAmount, otherwise) => otherwise;
    const businesses = await this.split.businesses.list(transaction, input.workspaceId);
    const numbers = new Map(businesses.map((business) => [business.registeredBusinessId, business.businessNumber]));
    // 번호는 사업자번호의 것이라 어느 묶음에서 받았든 이 사업장이 본 값이다.
    const tickets = await this.split.tickets.readTickets(transaction, {
      auctionAttemptIds: [input.auctionAttemptId], groupWorkspaceIds: [], businessNumbers: [...new Set(numbers.values())],
    });
    return (registeredBusinessId, baseAmount, otherwise) => {
      if (otherwise.state === "none" && otherwise.reason === "outside-pass") return otherwise;
      const ticket = latestByNumber(tickets, baseAmount).get(numbers.get(registeredBusinessId) ?? "");
      return ticket === undefined ? otherwise : { state: "value", value: cellValueOf(ticket.cell, baseAmount), modelVersion: ticket.methodVersion };
    };
  }
}
