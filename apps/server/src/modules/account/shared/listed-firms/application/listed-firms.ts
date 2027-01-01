/**
 * @module 책임: 업체의 12달 합계에 운영자 기준, 우리 고객, 전화하지 않을 업체, 계정이 든 자리를 붙여 업체 줄을 만든다(ADR 0157).
 *
 * 업체 목록은 전국 업체를, 통화 화면은 담은 업체만 읽는다. 두 화면이 같은 업체를 다른 숫자나 다른 묶음으로 보이지 않게 줄은 여기서만 만든다.
 */
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../../procurement/application/auction-reader";
import type { FirmPeriodBuildRecord, FirmPeriodReader } from "../../../../procurement/shared/firm-period/application/firm-period-reader";
import type { FirmPeriodTotals } from "../../../../procurement/shared/firm-period/domain/firm-period-totals";
import { firmPlacer, seatKey, type FirmPlacement } from "../domain/firm-standing";
import type { FirmListRuleRecord, ListedFirmStore } from "./listed-firm-store";

export interface ListedFirm {
  readonly totals: FirmPeriodTotals;
  readonly placement: FirmPlacement;
}

export interface ListedFirmsView {
  readonly build: Omit<FirmPeriodBuildRecord, "firms"> | null;
  readonly rule: FirmListRuleRecord | null;
  /** 업체가 주로 넣는 지역과 기준에서 빼는 지역이다. */
  readonly areas: readonly CodeReferenceRecord[];
  readonly firms: readonly ListedFirm[];
}

export interface ListedFirmsScope {
  /** 우리 고객으로 세는 계정이다. 업체 화면과 할 일이 쓰는 집합을 부르는 쪽이 넘긴다. */
  readonly customerWorkspaceIds: readonly bigint[];
  /** 적으면 이 업체들만 읽는다. 적지 않으면 합계가 있는 업체 전부다. */
  readonly supplierPartyIds?: readonly bigint[];
}

export class ListedFirms {
  constructor(
    private readonly periods: FirmPeriodReader,
    private readonly store: ListedFirmStore,
  ) {}

  async read(transaction: TransactionHandle, scope: ListedFirmsScope): Promise<ListedFirmsView> {
    const rule = await this.store.currentRule(transaction);
    const counted = await this.periods.readBuild(transaction, scope.supplierPartyIds);
    if (counted === null) {
      return { build: null, rule, areas: await this.store.describeAreas(transaction, rule?.excludedAreaCodeValueIds ?? []), firms: [] };
    }
    const { firms, ...build } = counted;
    const placementOf = firmPlacer({
      rule,
      periodThroughKst: build.throughKst,
      customerSupplierPartyIds: await this.store.supplierPartiesOf(transaction, scope.customerWorkspaceIds),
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
