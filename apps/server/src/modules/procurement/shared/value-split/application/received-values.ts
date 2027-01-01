/**
 * @module 책임: 공고 하나에서 계정의 사업장이 받은 번호의 값을 찾는다(ADR 0148 결정 3·7, #1571). 번호는 사업자번호의 것이라 어느 계정에서 받았든 이 사업장의
 * 값이다.
 *
 * 번호는 같은 공고를 연 다른 계정의 요청으로도 정해진다. 여기서 낸 값을 이 계정이 봤는지는 부르는 쪽이 화면 장부와 견준다(ADR 0156 결정 2).
 */
import type { BaseRelativeBidRate, Money } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import { cellValueOf } from "./cell-value";
import { latestByNumber } from "./given-tickets";
import type { NewTicket, TicketStore } from "./ticket-store";

export interface ReceivedValue {
  readonly method: NewTicket["method"];
  readonly baseRelativeRate: BaseRelativeBidRate;
}

/** 사업장이 받은 번호의 값이다. 번호를 받지 않았으면 없다. */
export type ReceivedValueOf = (registeredBusinessId: bigint) => ReceivedValue | undefined;

export class ReceivedValues {
  constructor(private readonly ports: {
    readonly snapshot: UnitOfWork;
    readonly businesses: Pick<RegisteredBusinessReader, "list">;
    readonly tickets: Pick<TicketStore, "readTickets">;
  }) {}

  /** 마감 뒤에는 번호를 새로 저장하지 않으므로, 결과를 읽은 시점과 따로 읽어도 답이 같다. */
  async read(input: { readonly workspaceId: bigint; readonly auctionAttemptId: bigint; readonly baseAmount: Money }): Promise<ReceivedValueOf> {
    const { snapshot, businesses, tickets } = this.ports;
    return snapshot.run(async (transaction) => {
      const numbers = new Map((await businesses.list(transaction, input.workspaceId)).map((business) => [business.registeredBusinessId, business.businessNumber]));
      const given = latestByNumber(await tickets.readTickets(transaction, {
        auctionAttemptIds: [input.auctionAttemptId], businessNumbers: [...new Set(numbers.values())],
      }), input.baseAmount);
      return (registeredBusinessId) => {
        const ticket = given.get(numbers.get(registeredBusinessId) ?? "");
        return ticket === undefined ? undefined : { method: ticket.method, baseRelativeRate: cellValueOf(ticket.cell, input.baseAmount).rate };
      };
    });
  }
}
