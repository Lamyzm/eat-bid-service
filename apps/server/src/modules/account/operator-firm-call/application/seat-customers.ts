/** @module 책임: 업체가 주로 넣는 지역과 품목에 이미 든 고객을 이름과 함께 찾는다(ADR 0158). 담기와 통화 시작 앞에서, 그리고 목록에 함께 보인다. */
import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { FirmPeriodReader } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import type { OperatorCustomerNameRecord } from "../../application/operator-customer-reader";
import type { OperatorTaskReader } from "../../application/operator-task-reader";
import { firmSeat, sharesSeat, type FirmSeat } from "../domain/call-rules";
import type { FirmCallReader } from "./firm-call-reader";

export interface SeatCustomer {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
}

export type AccountSeat = Awaited<ReturnType<FirmCallReader["accountSeats"]>>[number];

export const workspacesInSeat = (seats: readonly AccountSeat[], seat: FirmSeat | null): readonly bigint[] =>
  seat === null ? [] : [...new Set(seats
    .filter((entry) => sharesSeat(seat, { areaCodeValueId: entry.areaCodeValueId, items: [entry.item] }))
    .map((entry) => entry.workspaceId))];

export class SeatCustomers {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: FirmCallReader,
    private readonly periods: FirmPeriodReader,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
  ) {}

  /**
   * 담겨 있지 않은 업체를 담거나 그 업체에 전화하기 전에 알릴 고객이다. 알리기만 하므로 쓰는 거래 밖에서 먼저 읽는다. 담을 수 없는 업체는 쓰는 거래가
   * 까닭을 답하므로 여기서는 빈 목록이다.
   */
  async beforeAdding(supplierPartyId: bigint): Promise<readonly SeatCustomer[]> {
    const workspaceIds = await this.snapshot.run(async (transaction) => {
      const state = (await this.reader.states(transaction, [supplierPartyId])).get(supplierPartyId);
      if (state === undefined || state.declined || state.inList) return [];
      const build = await this.periods.readBuild(transaction, [supplierPartyId]);
      return workspacesInSeat(await this.reader.accountSeats(transaction), firmSeat(build?.firms[0]));
    });
    return this.named(workspaceIds);
  }

  async named(workspaceIds: readonly bigint[]): Promise<readonly SeatCustomer[]> {
    const described = await this.customers.describeCustomers(workspaceIds);
    return workspaceIds.map((workspaceId) => ({ workspaceId, name: described.get(workspaceId)?.name ?? { kind: "unnamed" } }));
  }
}
