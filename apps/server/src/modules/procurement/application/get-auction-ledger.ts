/**
 * @module 책임: 사업장별·기관별 공고 장부를 요청자 워크스페이스의 등록 사업장 범위로 정하고, 한 읽기 스냅샷의 개찰 사실·이용권 기간·
 * 값 받는 업체와 학습 맞춤 값으로 장부 줄을 모으는 use case를 소유한다(#307, ADR 0090 결정 10).
 *
 * 두 경로는 회차를 고르는 길만 다르다. 줄 하나(공고 × 사업장)는 같은 사실·같은 규칙(`auction-ledger-row`)·같은 값 읽기로 만든다 —
 * 그래야 결과·학교·공고 상세가 같은 공고를 같은 값으로 센다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { KST_TIME_ZONE, kstMonthFirstDayText, kstMonthOf, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import type { LedgerAccountFirms } from "../domain/learned-firm-history";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { organizationId as toOrganizationId } from "../domain/organization-id";
import type { AccountLearnedFirmReader } from "./account-learned-firm";
import type { BusinessAreaReader } from "./business-area-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import {
  AUCTION_LEDGER_CALCULATION_VERSION,
  beforePassOf,
  eatbidOf,
  ledgerShareOf,
  ledgerRow,
  type AuctionLedgerRowRecord,
} from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { businessSigungu, withinBusinessArea } from "./ledger-business-area";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import { OrganizationNotFound } from "./organization-not-found";

/** 사업장별 장부가 한 번에 받는 창의 최대 달 수다. 기관별 장부의 "지난 12달"과 같다. */
export const MAX_AUCTION_LEDGER_MONTHS = 12;

export type AuctionLedgerScope =
  | {
    readonly kind: "business";
    readonly registeredBusinessId: bigint;
    readonly fromMonth: KstMonth;
    readonly throughMonth: KstMonth;
    /** 참이면 이용권 밖 줄에 이용권 전 값을 싣는다(`include=before-pass`, #394). */
    readonly withBeforePass: boolean;
  }
  | {
    readonly kind: "organization";
    readonly organizationId: bigint;
    readonly months: number;
    /** 참이면 줄마다 낙찰 업체를 싣는다(`include=winner`). */
    readonly withWinner: boolean;
    /** 참이면 사업장 시군구와 줄마다 공고 제한지역·그 안 여부를 싣는다(`include=business-area`, PDR-0021 결정 1). */
    readonly withBusinessArea?: boolean;
    /** 참이면 줄마다 명단 줄 수와 원천 명단 크기를 싣는다(`include=roster-source`). */
    readonly withRosterSource?: boolean;
  };

export interface AuctionLedgerRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly roundSummaryBuildId: bigint | null;
  readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly linked: boolean }[];
  readonly rows: readonly AuctionLedgerRowRecord[];
  /** 사업장 지역을 물었을 때만 있다. 원본 업체로 이어진 사업장마다 시도 전체를 뺀 시군구다. */
  readonly businessAreas?: readonly { readonly registeredBusinessId: bigint; readonly areas: readonly CodeReferenceRecord[] }[];
}

/** 시작 달이 끝 달보다 늦거나 창이 상한을 넘는다. 입력 오류라 400이다. */
export class AuctionLedgerWindowInvalid extends Error {
  constructor(readonly fromMonth: string, readonly throughMonth: string) {
    super(`Auction ledger window ${fromMonth}..${throughMonth} is invalid`);
    this.name = "AuctionLedgerWindowInvalid";
  }
}

export type AuctionLedgerFailure =
  | ProcurementDependencyUnavailable
  | RegisteredBusinessNotFound
  | RegisteredBusinessForbidden
  | OrganizationNotFound
  | AuctionLedgerWindowInvalid;

interface LinkedBusiness {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint;
}

interface SnapshotFacts {
  readonly businesses: AuctionLedgerRecord["businesses"];
  readonly linked: readonly LinkedBusiness[];
  readonly roundSummaryBuildId: bigint | null;
  readonly facts: readonly AuctionLedgerFactRecord[];
  readonly passPeriods: readonly AccountPassPeriod[];
  /** 계정의 사업장과 학습 지정 이력이다. 줄마다 개찰 시각의 값 받는 업체를 되짚는다(`learnedFirmAt`). */
  readonly account: LedgerAccountFirms;
}

const NO_ACCOUNT_FIRMS: LedgerAccountFirms = { businesses: [], designations: [] };

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

function earlier(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(left, right) <= 0 ? left : right;
}

function isFailure(cause: unknown): cause is Exclude<AuctionLedgerFailure, ProcurementDependencyUnavailable> {
  return cause instanceof RegisteredBusinessNotFound || cause instanceof RegisteredBusinessForbidden
    || cause instanceof OrganizationNotFound || cause instanceof AuctionLedgerWindowInvalid;
}

export class GetAuctionLedger {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly reader: AuctionLedgerReader,
    private readonly learned: LearnedPickReader,
    private readonly accounts: Pick<AccountLearnedFirmReader, "readForValues">,
    private readonly clock: Clock,
    private readonly businessAreas: BusinessAreaReader,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly scope: AuctionLedgerScope }): Effect.Effect<AuctionLedgerRecord, AuctionLedgerFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => isFailure(cause) ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly workspaceId: bigint; readonly scope: AuctionLedgerScope }): Promise<AuctionLedgerRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 "이미 개찰한 회차" 판정이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const window = windowOf(input.scope, asOf);
    // 아직 개찰하지 않은 회차(예정 개찰 시각만 있는 회차)는 결과가 없다. 창의 끝을 지금으로 자른다.
    const range = {
      openedFrom: monthStart(window.fromMonth),
      openedBefore: earlier(monthStart(shiftKstMonth(window.throughMonth, 1)), asOf),
    };
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, input, range));
    const withBeforePass = input.scope.kind === "business" && input.scope.withBeforePass;
    const withRosterSource = input.scope.kind === "organization" && input.scope.withRosterSource === true;
    const lookups = await this.lookups(read, withBeforePass);
    // 사업장 지역은 넣을 공고 판정과 같은 reader·같은 창(지난 12달)으로 읽는다. 스냅샷 밖 읽기지만 지난 투찰에서 파생된 값이라 같은
    // 요청 안에서 어긋날 일이 없다. 장부 줄이 없는 사업장(원본 업체 미연결)은 칸을 내지 않는다.
    const sigunguByBusiness = await this.sigungu(input, read, asOf);
    const byParty = new Map<bigint, LinkedBusiness[]>();
    for (const business of read.linked) byParty.set(business.supplierPartyId, [...byParty.get(business.supplierPartyId) ?? [], business]);
    const rows = read.facts.flatMap((fact) => {
      const share = ledgerShareOf(read.passPeriods, read.account, fact.supplierPartyId, fact.openedAt);
      const lookup = lookups.byParty.get(fact.supplierPartyId)?.get(fact.auctionAttemptId);
      const eatbid = eatbidOf(fact, share === "inside-pass", lookup);
      const beforePass = withBeforePass ? beforePassOf(fact, share, lookup) : undefined;
      return (byParty.get(fact.supplierPartyId) ?? []).map((business) => {
        const row = ledgerRow(fact, business.registeredBusinessId, eatbid, beforePass);
        const sigungu = sigunguByBusiness?.get(business.registeredBusinessId);
        return {
          ...row,
          ...(withRosterSource ? { sourceRosterSize: fact.sourceRosterSize } : {}),
          ...(sigungu === undefined ? {} : {
            businessArea: {
              eligibilityAreas: fact.eligibilityAreas ?? null,
              within: withinBusinessArea(fact.eligibilityAreas ?? null, sigungu),
            },
          }),
        };
      });
    });
    return {
      asOf,
      calculationVersion: AUCTION_LEDGER_CALCULATION_VERSION,
      window,
      roundSummaryBuildId: read.roundSummaryBuildId,
      learnedValueBuild: lookups.valueBuild,
      businesses: read.businesses,
      rows,
      ...(sigunguByBusiness === null ? {} : {
        businessAreas: [...sigunguByBusiness].map(([registeredBusinessId, areas]) => ({ registeredBusinessId, areas })),
      }),
    };
  }

  /** 사업장 지역을 묻지 않았으면 null이다. 물었으면 원본 업체로 이어진 사업장마다 시군구 목록(비어 있을 수 있음)이다. */
  private async sigungu(
    input: { readonly workspaceId: bigint; readonly scope: AuctionLedgerScope },
    read: SnapshotFacts,
    asOf: Temporal.Instant,
  ): Promise<ReadonlyMap<bigint, readonly CodeReferenceRecord[]> | null> {
    if (input.scope.kind !== "organization" || input.scope.withBusinessArea !== true) return null;
    const records = await this.businessAreas.read(input.workspaceId, businessAreaWindowOf(asOf));
    const byBusiness = new Map(records.map((record) => [record.registeredBusinessId, record]));
    return new Map(read.linked.map((business) => {
      const record = byBusiness.get(business.registeredBusinessId);
      return [business.registeredBusinessId, businessSigungu(record?.areas ?? [], record?.soleAreaIds)];
    }));
  }

  private async readSnapshot(
    handle: TransactionHandle,
    input: { readonly workspaceId: bigint; readonly scope: AuctionLedgerScope },
    range: { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant },
  ): Promise<SnapshotFacts> {
    const { scope, workspaceId } = input;
    // 소유 판정과 기관 확인을 사실 조회보다 먼저 한다. 남의 사업장 id로 물었을 때 그 업체의 회차 유무가 응답으로 새지 않는다.
    const linkedOf = async (): Promise<{ businesses: SnapshotFacts["businesses"]; linked: LinkedBusiness[] }> => {
      if (scope.kind === "business") {
        const lookup = await this.businesses.find(handle, { workspaceId, registeredBusinessId: scope.registeredBusinessId });
        if (lookup.kind === "not-found") throw new RegisteredBusinessNotFound();
        if (lookup.kind === "forbidden") throw new RegisteredBusinessForbidden();
        const supplier = lookup.kind === "found" && lookup.business.supplier.kind === "linked" ? lookup.business.supplier.supplierPartyId : null;
        return {
          businesses: [{ registeredBusinessId: scope.registeredBusinessId, linked: supplier !== null }],
          linked: supplier === null ? [] : [{ registeredBusinessId: scope.registeredBusinessId, supplierPartyId: supplier }],
        };
      }
      if (!await this.reader.organizationExists(handle, scope.organizationId)) {
        throw new OrganizationNotFound(toOrganizationId(scope.organizationId));
      }
      const registered = await this.businesses.list(handle, workspaceId);
      return {
        businesses: registered.map((business) => ({
          registeredBusinessId: business.registeredBusinessId,
          linked: business.supplier.kind === "linked",
        })),
        linked: registered.flatMap((business) => business.supplier.kind === "linked"
          ? [{ registeredBusinessId: business.registeredBusinessId, supplierPartyId: business.supplier.supplierPartyId }]
          : []),
      };
    };
    const { businesses, linked } = await linkedOf();
    const roundSummaryBuildId = await this.reader.activeRoundSummaryBuildId(handle);
    const parties = [...new Set(linked.map((business) => business.supplierPartyId))];
    if (roundSummaryBuildId === null || parties.length === 0) {
      return { businesses, linked, roundSummaryBuildId, facts: [], passPeriods: [], account: NO_ACCOUNT_FIRMS };
    }
    const facts = scope.kind === "business"
      ? await this.reader.findBySupplier(handle, { ...range, supplierPartyId: parties[0]! })
      : await this.reader.findByOrganization(handle, {
        ...range,
        organizationId: scope.organizationId,
        supplierPartyIds: parties,
        withWinner: scope.withWinner,
        withEligibilityAreas: scope.withBusinessArea === true,
      });
    // 사업장은 오늘 값 판정과 같은 읽기(`readForValues`)로 읽는다 — 장부가 화면과 다른 업체를 "안"으로 세지 않게. 지정은 지금 것이
    // 아니라 이력 전부를 읽어 줄마다 그 시각의 값 받는 업체를 가린다.
    const [passPeriods, account, designations] = await Promise.all([
      this.reader.listPassPeriods(handle, workspaceId),
      this.accounts.readForValues(handle, workspaceId),
      this.reader.listDesignationPeriods(handle, workspaceId),
    ]);
    return {
      businesses,
      linked,
      roundSummaryBuildId,
      facts,
      passPeriods,
      account: { businesses: account.businesses, designations },
    };
  }

  /**
   * 학습 값은 하한율 90인 회차만, 이용권 안 회차와 (물었으면) 이용권 전 회차만 묻는다 — 그 밖의 회차는 값이 있어도 내지 않는다. 값
   * 읽기가 실패하면 503이다. "계산 안 됨"으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
   */
  private async lookups(read: SnapshotFacts, withBeforePass: boolean): Promise<{
    readonly byParty: ReadonlyMap<bigint, ReadonlyMap<bigint, LearnedPickLookup>>;
    readonly valueBuild: AuctionLedgerRecord["learnedValueBuild"];
  }> {
    const wanted = new Map<bigint, Set<bigint>>();
    for (const fact of read.facts) {
      if (fact.floorRate !== LEARNED_PICK_FLOOR_RATE) continue;
      const share = ledgerShareOf(read.passPeriods, read.account, fact.supplierPartyId, fact.openedAt);
      if (share === "elsewhere" || (share === "before-pass" && !withBeforePass)) continue;
      wanted.set(fact.supplierPartyId, (wanted.get(fact.supplierPartyId) ?? new Set()).add(fact.auctionAttemptId));
    }
    const byParty = new Map<bigint, ReadonlyMap<bigint, LearnedPickLookup>>();
    let valueBuild: AuctionLedgerRecord["learnedValueBuild"] = null;
    for (const [supplierPartyId, auctions] of wanted) {
      const values = await this.learned.read({ supplierPartyId, auctionAttemptIds: [...auctions] });
      byParty.set(supplierPartyId, values.byAuction);
      valueBuild ??= values.valueBuild;
    }
    return { byParty, valueBuild };
  }
}

function windowOf(scope: AuctionLedgerScope, asOf: Temporal.Instant): AuctionLedgerRecord["window"] {
  if (scope.kind === "organization") {
    const throughMonth = kstMonthOf(asOf);
    return { fromMonth: shiftKstMonth(throughMonth, 1 - scope.months), throughMonth };
  }
  const span = kstMonthSpan(scope.fromMonth, scope.throughMonth);
  if (span < 1 || span > MAX_AUCTION_LEDGER_MONTHS) throw new AuctionLedgerWindowInvalid(scope.fromMonth, scope.throughMonth);
  return { fromMonth: scope.fromMonth, throughMonth: scope.throughMonth };
}
