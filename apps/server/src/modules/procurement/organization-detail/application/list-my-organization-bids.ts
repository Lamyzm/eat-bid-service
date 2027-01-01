/**
 * @module 책임: 이 학교에 내 워크스페이스 사업장마다 처음 회차부터 넣은 값(`listMyOrganizationBids`) use case — 요청자의 등록 사업장 범위를 정하고, 투찰률을 장부의 내 값과
 * 같은 셈으로 기초금액 대비 %로 옮긴다 — 를 소유한다(#1612).
 */
import { maxOrganizationHistoryRounds } from "@eatbid/contracts";
import type { BaseRelativeBidRate, Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { baseRelativeOf } from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { organizationId as toOrganizationId } from "../../domain/organization-id";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import type { OrganizationOwnBidFact, OrganizationOwnBidReader } from "./organization-own-bid-reader";

export interface ListMyOrganizationBidsInput {
  readonly workspaceId: bigint;
  readonly organizationId: bigint;
}

export interface MyOrganizationBidRecord {
  readonly auctionAttemptId: bigint;
  readonly rate: BaseRelativeBidRate | null;
}

export interface MyOrganizationBusinessBidsRecord {
  readonly registeredBusinessId: bigint;
  /** 거짓이면 원본 업체로 이어지지 않아 넣었는지 알 수 없다. */
  readonly linked: boolean;
  readonly bids: readonly MyOrganizationBidRecord[];
  readonly sampleCount: number;
}

export interface MyOrganizationBidsRecord {
  readonly asOf: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly roundSummaryBuildId: bigint | null;
  readonly businesses: readonly MyOrganizationBusinessBidsRecord[];
}

function bidOf(fact: OrganizationOwnBidFact): MyOrganizationBidRecord {
  const { auctionAttemptId, ownLowestRate, plannedAmount, baseAmount } = fact;
  return {
    auctionAttemptId,
    rate: ownLowestRate === null || plannedAmount === null ? null : baseRelativeOf(ownLowestRate, plannedAmount, baseAmount),
  };
}

/**
 * 이용권을 묻지 않는다. 넣은 값은 eaT가 공개한 명단의 사실이고 eatbid가 낸 값이 아니다. 회차의 끝은 `ListOrganizationRoundHistory`와 같은 규칙으로 잘라, 차트에 없는
 * 회차의 내 값이 먼저 오지 않는다.
 */
export class ListMyOrganizationBids {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly reader: OrganizationOwnBidReader,
    private readonly clock: Clock,
  ) {}

  execute(input: ListMyOrganizationBidsInput): Effect.Effect<MyOrganizationBidsRecord, OrganizationNotFound | ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OrganizationNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read({ workspaceId, organizationId }: ListMyOrganizationBidsInput): Promise<MyOrganizationBidsRecord> {
    const asOf = this.clock.now();
    const openedBefore = latestPublishedOpening(asOf);
    return this.snapshot.run(async (handle) => {
      const registered = (await this.businesses.list(handle, workspaceId)).map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
      }));
      // 두 사업장이 같은 업체로 이어질 수 있다. 업체는 한 번만 읽고 사업장마다 같은 값을 준다.
      const supplierPartyIds = [...new Set(registered.flatMap((business) => business.supplierPartyId ?? []))];
      const read = await this.reader.readOwnBids(handle, { organizationId, openedBefore, supplierPartyIds, limit: maxOrganizationHistoryRounds });
      if (read === null) throw new OrganizationNotFound(toOrganizationId(organizationId));
      return {
        asOf,
        openedBefore,
        roundSummaryBuildId: read.roundSummaryBuildId,
        businesses: registered.map(({ registeredBusinessId, supplierPartyId }) => {
          const own = supplierPartyId === null ? undefined : read.bySupplier.get(supplierPartyId);
          return { registeredBusinessId, linked: supplierPartyId !== null, bids: own?.bids.map(bidOf) ?? [], sampleCount: own?.sampleCount ?? 0 };
        }),
      };
    });
  }
}
