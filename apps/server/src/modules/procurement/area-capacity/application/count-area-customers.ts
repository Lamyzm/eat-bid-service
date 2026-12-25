/**
 * @module 책임: 이용 중인 고객의 사업장이 지역마다 몇 곳인지 세고, 고객 한 명의 사업장이 드는 지역마다 그 수를 붙이는 use case를 소유한다
 * (#1435, ADR 0146 결정 7).
 *
 * 세는 고객은 지금 이용 중인 계정뿐이다. 만료된 고객과 아직 켜지 않은 고객은 값을 받지 않아 같은 공고에 우리 값으로 넣지 않는다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorCustomerNameRecord } from "../../../account/application/operator-customer-reader";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { PassTaskReader } from "../../../entitlement/application/pass-task-reader";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { firmWindowOf } from "../../application/firm-detail";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { KST_TIME_ZONE, type KstMonth } from "../../domain/kst-month";
import { capacityInUse } from "../domain/area-capacity";
import type { AreaCapacityStore } from "./area-capacity-store";
import type { AreaBusinessRecord, AreaCustomerReader } from "./area-customer-reader";

/** 지역을 정하는 규칙이나 세는 창을 바꾸면 올린다(AGENTS 7). */
export const AREA_CUSTOMERS_CALCULATION_VERSION = "area-customers-1";

export interface AreaCustomersBasis {
  readonly asOf: Temporal.Instant;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly firmRoundLineage: MartBuildLineage | null;
  readonly eligibilityRoundLineage: MartBuildLineage | null;
}

/**
 * 사업장의 자리를 무엇으로 정했는지다. 넣을 공고의 지역 출처(`BusinessAreaSource`)와 다른 말을 쓰는 까닭은 규칙이 달라서다. 시도 전체 제한 공고에만 넣은
 * 사업장은 넣을 공고에서는 지난 투찰로 지역이 정해지고, 자리에서는 `unknown`이다.
 */
export type SeatAreaSource = "most-bid" | "operator" | "unknown";

export interface PlacedBusiness {
  readonly business: AreaBusinessRecord;
  readonly source: SeatAreaSource;
  /** 고른 지역이면 넣은 공고 수가 null이다. */
  readonly areas: readonly { readonly area: EligibilityAreaRecord; readonly noticeCount: number | null }[];
}

export interface NamedBusiness extends PlacedBusiness {
  readonly customerName: OperatorCustomerNameRecord;
}

export interface AreaCustomersView {
  readonly basis: AreaCustomersBasis;
  readonly areas: readonly {
    readonly area: EligibilityAreaRecord;
    readonly capacity: number;
    readonly customerBusinessCount: number;
    /** `areaNoticeCount`는 이 지역 공고에 넣은 수다. 고른 지역이면 null이다. */
    readonly businesses: readonly (NamedBusiness & { readonly areaNoticeCount: number | null })[];
  }[];
  readonly unknownAreaBusinesses: readonly NamedBusiness[];
}

export interface CustomerAreaCountsView {
  readonly basis: AreaCustomersBasis;
  readonly businesses: readonly {
    readonly registeredBusinessId: bigint;
    readonly source: SeatAreaSource;
    readonly noticeCount: number | null;
    readonly areas: readonly {
      readonly area: EligibilityAreaRecord;
      readonly noticeCount: number | null;
      readonly capacity: number;
      readonly customerBusinessCount: number;
      /** 그 수에 이 사업자번호가 이미 들었는가. 켜지 않은 고객의 번호도 이용 중인 다른 고객이 등록했으면 들어 있다. */
      readonly countsThisBusiness: boolean;
    }[];
  }[];
}

export class AreaCustomerNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Customer is not found");
    this.name = "AreaCustomerNotFound";
  }
}

/**
 * 사업장이 드는 지역이다. 지난 투찰이 먼저이고 없으면 운영자가 고른 지역이다. 가장 많이 넣은 지역이 같은 수로 여럿이거나 고른 지역이 여럿이면 하나를
 * 고르지 않고 모두에 센다. 자리로 세지 않는 시도 전체 공고에만 넣은 사업장은 지난 투찰로 지역을 알 수 없으므로 고른 지역을 쓴다.
 */
export function placementOf(business: AreaBusinessRecord): PlacedBusiness {
  if (business.topBidAreas.length > 0) return { business, source: "most-bid", areas: business.topBidAreas };
  if (business.chosenAreas.length > 0) {
    return { business, source: "operator", areas: business.chosenAreas.map((area) => ({ area, noticeCount: null })) };
  }
  return { business, source: "unknown", areas: [] };
}

/** 사업장 수는 서로 다른 사업자번호의 수다. 두 고객이 같은 번호를 등록해도 공고에 들어가는 업체는 하나다. */
function businessCountOf(placed: readonly PlacedBusiness[]): number {
  return new Set(placed.map(({ business }) => business.businessNumber)).size;
}

function inArea<Placed extends PlacedBusiness>(placed: readonly Placed[], codeValueId: bigint): readonly Placed[] {
  return placed.filter(({ areas }) => areas.some(({ area }) => area.codeValueId === codeValueId));
}

export class CountAreaCustomers {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: AreaCustomerReader,
    private readonly capacities: Pick<AreaCapacityStore, "decided">,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
    private readonly passes: Pick<PassTaskReader, "standing">,
    private readonly clock: Clock,
  ) {}

  /** 고객 사업장이 있거나 운영자가 받을 수를 정한 지역이다. 코드 순이다. */
  list(): Effect.Effect<AreaCustomersView, ProcurementDependencyUnavailable> {
    return this.attempt(async () => {
      const { basis, counted, decided, capacityOf } = await this.read(null);
      const names = await this.customers.describeCustomers([...new Set(counted.map(({ business }) => business.workspaceId))]);
      const named = counted.map((placed): NamedBusiness => ({
        ...placed,
        customerName: names.get(placed.business.workspaceId)?.name ?? { kind: "unnamed" },
      }));
      const areas = new Map([...decided, ...named.flatMap((placed) => placed.areas)].map(({ area }) => [area.codeValueId, area]));
      return {
        basis,
        areas: [...areas.values()].sort((left, right) => left.code < right.code ? -1 : 1).map((area) => {
          const businesses = inArea(named, area.codeValueId).map((placed) => ({
            ...placed,
            areaNoticeCount: placed.areas.find((row) => row.area.codeValueId === area.codeValueId)?.noticeCount ?? null,
          }));
          return { area, capacity: capacityOf(area), customerBusinessCount: businessCountOf(businesses), businesses };
        }),
        unknownAreaBusinesses: named.filter((placed) => placed.source === "unknown"),
      };
    });
  }

  /** 이용 중이 아닌 고객도 볼 수 있다. 계정을 켜기 전에 그 지역의 남은 자리를 보는 데 쓴다. */
  forCustomer(workspaceId: bigint): Effect.Effect<CustomerAreaCountsView, ProcurementDependencyUnavailable | AreaCustomerNotFound> {
    return this.attempt(async () => {
      if (!(await this.customers.describeCustomers([workspaceId])).has(workspaceId)) return null;
      const { basis, own, counted, capacityOf } = await this.read(workspaceId);
      return {
        basis,
        businesses: own.map(({ business, source, areas }) => ({
          registeredBusinessId: business.registeredBusinessId,
          source,
          noticeCount: business.noticeCount,
          areas: areas.map(({ area, noticeCount }) => {
            const there = inArea(counted, area.codeValueId);
            return {
              area,
              noticeCount,
              capacity: capacityOf(area),
              customerBusinessCount: businessCountOf(there),
              countsThisBusiness: there.some((other) => other.business.businessNumber === business.businessNumber),
            };
          }),
        })),
      };
    }).pipe(Effect.flatMap((view) => view === null ? Effect.fail(new AreaCustomerNotFound()) : Effect.succeed(view)));
  }

  private async read(workspaceId: bigint | null) {
    const asOf = this.clock.now();
    const { window, range } = firmWindowOf("12m", asOf);
    const { active } = await this.passes.standing({ now: asOf, today: asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate() });
    const activeIds = new Set(active);
    const workspaceIds = [...new Set(workspaceId === null ? active : [...active, workspaceId])];
    const { decided, businesses, ...lineages } = await this.snapshot.run(async (handle) => ({
      decided: await this.capacities.decided(handle),
      ...await this.reader.read(handle, { workspaceIds, ...range }),
    }));
    const placed = businesses.map(placementOf);
    const capacities = new Map(decided.map(({ area, capacity }) => [area.codeValueId, capacity]));
    return {
      basis: { asOf, window, ...lineages } satisfies AreaCustomersBasis,
      decided,
      counted: placed.filter(({ business }) => activeIds.has(business.workspaceId)),
      own: placed.filter(({ business }) => business.workspaceId === workspaceId),
      capacityOf: (area: EligibilityAreaRecord) => capacityInUse(capacities.get(area.codeValueId) ?? null),
    };
  }

  private attempt<A>(work: () => Promise<A>): Effect.Effect<A, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }
}
