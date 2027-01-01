/** @module 책임: 전국 업체의 12달 합계에 운영자 기준, 우리 고객, 전화하지 않을 업체, 계정이 든 자리를 붙여 목록 한 벌을 만드는 use case를 소유한다(ADR 0157). */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";
import type { FirmPeriodBuildRecord, FirmPeriodReader } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import type { FirmPeriodTotals } from "../../../procurement/shared/firm-period/domain/firm-period-totals";
import type { OperatorSharedCustomers } from "../../application/operator-shared-customers";
import { firmPlacer, seatKey, type FirmPlacement } from "../domain/firm-standing";
import { FirmListUnavailable } from "./firm-list-failures";
import type { FirmListRuleRecord, FirmListStore } from "./firm-list-store";

export interface ListedFirm {
  readonly totals: FirmPeriodTotals;
  readonly placement: FirmPlacement;
}

export interface FirmListView {
  readonly build: Omit<FirmPeriodBuildRecord, "firms"> | null;
  readonly rule: FirmListRuleRecord | null;
  readonly areas: readonly CodeReferenceRecord[];
  readonly firms: readonly ListedFirm[];
  readonly asOf: Temporal.Instant;
}

export class ReadFirmList {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly periods: FirmPeriodReader,
    private readonly store: FirmListStore,
    private readonly customers: Pick<OperatorSharedCustomers, "counted">,
    private readonly clock: Clock,
  ) {}

  read(): Effect.Effect<FirmListView, FirmListUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        // 우리 고객은 업체 화면과 할 일이 쓰는 것과 같은 집합이다. 여기서 따로 정하면 두 화면이 다른 업체를 고객이라고 한다.
        const workspaceIds = [...(await this.customers.counted(asOf)).keys()];
        return { ...await this.snapshot.run((transaction) => this.assemble(transaction, workspaceIds)), asOf };
      },
      catch: (cause) => new FirmListUnavailable(cause),
    });
  }

  private async assemble(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<Omit<FirmListView, "asOf">> {
    const rule = await this.store.currentRule(transaction);
    const counted = await this.periods.readBuild(transaction);
    if (counted === null) {
      return { build: null, rule, areas: await this.store.describeAreas(transaction, rule?.excludedAreaCodeValueIds ?? []), firms: [] };
    }
    const { firms, ...build } = counted;
    const placementOf = firmPlacer({
      rule,
      periodThroughKst: build.throughKst,
      customerSupplierPartyIds: await this.store.supplierPartiesOf(transaction, workspaceIds),
      declinedSupplierPartyIds: await this.store.declinedSupplierParties(transaction),
      occupiedSeats: new Set((await this.store.occupiedSeats(transaction)).map((seat) => seatKey(seat.areaCodeValueId, seat.item))),
    });
    const areaIds = new Set([
      ...firms.flatMap((firm) => firm.mainArea === null ? [] : [firm.mainArea.codeValueId]),
      ...rule?.excludedAreaCodeValueIds ?? [],
    ]);
    return {
      build,
      rule,
      areas: await this.store.describeAreas(transaction, [...areaIds]),
      firms: firms.map((totals) => ({ totals, placement: placementOf(totals) })),
    };
  }
}
