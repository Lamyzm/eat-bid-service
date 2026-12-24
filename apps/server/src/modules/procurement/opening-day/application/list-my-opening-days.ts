/**
 * @module 책임: 내 사업장이 넣은 공고가 있는 개찰일 목록(`listMyOpeningDays`)에서 묻는 사업장의 소유 판정과, 명단이 공개된 공고만 세는 경계를 소유한다
 * (ADR 0134 결정 3·5).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { AuctionLedgerReader } from "../../application/auction-ledger-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { partiesOf, selectMyLedgerBusinesses } from "../../application/my-auction-ledger";
import type { KstDate } from "../../domain/kst-day";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import { OPENING_DAY_CALCULATION_VERSION } from "./get-opening-day";
import { openingDaysOf, type OpeningDayListDayRecord } from "./list-opening-days";
import type { MyOpeningDayListFactsRecord, OpeningDayListReader } from "./opening-day-list-reader";
import { openingDayListWindow } from "./opening-day-window";

export interface MyOpeningDayListRecord extends Pick<MyOpeningDayListFactsRecord, "regions"> {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly roundSummaryBuildId: bigint | null;
  readonly from: KstDate;
  readonly to: KstDate;
  readonly days: readonly OpeningDayListDayRecord[];
}

export class ListMyOpeningDays {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly summary: Pick<AuctionLedgerReader, "activeRoundSummaryBuildId">,
    private readonly reader: OpeningDayListReader,
    private readonly clock: Clock,
  ) {}

  /** `businessIds`가 null이면 활성 등록 사업장 전부다. 하나라도 이 계정의 것이 아니면 읽기 전에 거절한다. */
  execute(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Effect.Effect<
    MyOpeningDayListRecord,
    RegisteredBusinessForbidden | ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly businessIds: readonly bigint[] | null }): Promise<MyOpeningDayListRecord> {
    const asOf = this.clock.now();
    const { from, to, openedFrom, openedBefore } = openingDayListWindow(asOf);
    const read = await this.snapshot.run(async (handle) => {
      const selected = await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds);
      const buildId = await this.summary.activeRoundSummaryBuildId(handle);
      const supplierPartyIds = partiesOf(selected);
      const facts: MyOpeningDayListFactsRecord = buildId === null || supplierPartyIds.length === 0
        ? { counts: [], regions: [] }
        : await this.reader.listOwn(handle, { openedFrom, openedBefore, publishedThrough: latestPublishedOpening(asOf), buildId, supplierPartyIds });
      return { buildId, facts };
    });
    return {
      asOf,
      calculationVersion: OPENING_DAY_CALCULATION_VERSION,
      roundSummaryBuildId: read.buildId,
      from,
      to,
      regions: read.facts.regions,
      days: openingDaysOf(read.facts.counts),
    };
  }
}
