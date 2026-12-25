/**
 * @module 책임: 사업장별·기관별 공고 장부를 요청자 워크스페이스의 등록 사업장 범위로 정하고, 한 읽기 스냅샷의 개찰 사실·이용권 기간과
 * 학습 맞춤 값으로 장부 줄을 모으는 use case를 소유한다(#307, #827).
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
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { organizationId as toOrganizationId } from "../domain/organization-id";
import { AccountReplayValues, splitCalculationVersion } from "../shared/value-split/application/account-replay-values";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import {
  AUCTION_LEDGER_CALCULATION_VERSION,
  beforePassOf,
  eatbidOf,
  ledgerShareOf,
  ledgerRow,
  type AuctionLedgerRowRecord,
} from "./auction-ledger-row";
import { REPLAY_NOT_COMPUTED, replayKey } from "./auction-ledger-replay";
import { ProcurementDependencyUnavailable } from "./failures";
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
    /** 참이면 줄마다 낙찰방식을 싣는다(`include=report`, #1147). 월별 보고가 셈할 공고를 고른다. */
    readonly withReport?: boolean;
    /** 참이면 줄마다 지금 방식으로 다시 계산한 값을 싣는다(`include=replay`, PDR-0034). */
    readonly withReplay?: boolean;
  }
  | {
    readonly kind: "organization";
    readonly organizationId: bigint;
    readonly months: number;
    /** 참이면 줄마다 낙찰 업체를 싣는다(`include=winner`·`include=winner-party`). */
    readonly withWinner: boolean;
    /** 참이면 줄마다 지금 방식으로 다시 계산한 값을 싣는다(`include=replay`, PDR-0034). */
    readonly withReplay?: boolean;
  };

export interface AuctionLedgerRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly roundSummaryBuildId: bigint | null;
  readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  /** 다시 계산한 값을 물었을 때만 있다. 읽은 재생 성적 활성 build이고, 아직 없으면 null이다(AGENTS 7). */
  readonly replayBuild?: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly linked: boolean }[];
  readonly rows: readonly AuctionLedgerRowRecord[];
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
  /** 월별 보고 칸을 물었을 때만 있다. 사실들의 낙찰방식 코드 값 id → 공개 참조다. */
  readonly awardMethods?: ReadonlyMap<bigint, CodeReferenceRecord>;
}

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
    private readonly clock: Clock,
    /** 다시 계산한 값의 재료다. 묻지 않는 호출만 있는 조립(시험)은 비워 둔다 — 비운 채 물으면 503이다(값을 없다고 말하지 않는다). */
    private readonly replay: AccountReplayValues = new AccountReplayValues(null),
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
    const range = ledgerOpenedRange(window, asOf);
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, input, range));
    const withBeforePass = input.scope.kind === "business" && input.scope.withBeforePass;
    const lookups = await this.lookups(read, withBeforePass);
    const replay = input.scope.withReplay === true ? await this.replay.read({ workspaceId: input.workspaceId, facts: read.facts }) : undefined;
    const byParty = new Map<bigint, LinkedBusiness[]>();
    for (const business of read.linked) byParty.set(business.supplierPartyId, [...byParty.get(business.supplierPartyId) ?? [], business]);
    const rows = read.facts.flatMap((fact) => {
      const share = ledgerShareOf(read.passPeriods, fact.openedAt);
      const lookup = lookups.byParty.get(fact.supplierPartyId)?.get(fact.auctionAttemptId);
      const eatbid = eatbidOf(fact, share === "inside-pass", lookup);
      const beforePass = withBeforePass ? beforePassOf(fact, share, lookup) : undefined;
      const awardMethod = read.awardMethods === undefined ? undefined : awardMethodOf(fact, read.awardMethods);
      return (byParty.get(fact.supplierPartyId) ?? []).map((business) => {
        const row = ledgerRow(fact, business.registeredBusinessId, eatbid, beforePass);
        const replayed = replay?.values.get(replayKey(fact.supplierPartyId, fact.auctionAttemptId));
        return {
          ...row,
          ...(awardMethod === undefined ? {} : { awardMethod }),
          ...(replay === undefined ? {} : { replay: replayed ?? REPLAY_NOT_COMPUTED }),
        };
      });
    });
    return {
      asOf,
      calculationVersion: splitCalculationVersion(AUCTION_LEDGER_CALCULATION_VERSION, replay?.splitRule ?? null),
      window,
      roundSummaryBuildId: read.roundSummaryBuildId,
      learnedValueBuild: lookups.valueBuild,
      ...(replay === undefined ? {} : { replayBuild: replay.build }),
      businesses: read.businesses,
      rows,
    };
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
    const roundSummaryBuildId = (await this.reader.roundSummaryBasis(handle))?.buildId ?? null;
    const parties = [...new Set(linked.map((business) => business.supplierPartyId))];
    if (roundSummaryBuildId === null || parties.length === 0) {
      return { businesses, linked, roundSummaryBuildId, facts: [], passPeriods: [] };
    }
    const facts = scope.kind === "business"
      ? await this.reader.findBySupplier(handle, { ...range, supplierPartyId: parties[0]! })
      : await this.reader.findByOrganization(handle, {
        ...range,
        organizationId: scope.organizationId,
        supplierPartyIds: parties,
        withWinner: scope.withWinner,
      });
    // 줄은 이 계정이 등록한 사업장의 것뿐이다. 등록한 사업장은 모두 값을 받으므로 몫은 이용권 기간만으로 가른다(#827).
    const passPeriods = await this.reader.listPassPeriods(handle, workspaceId);
    if (scope.kind !== "business" || scope.withReport !== true) return { businesses, linked, roundSummaryBuildId, facts, passPeriods };
    // 같은 스냅샷에서 읽는다. 코드 라벨은 화면 근거일 뿐이고, 고르는 열쇠는 체계와 코드다(AGENTS 2).
    const ids = [...new Set(facts.flatMap((fact) => fact.awardMethodCodeValueId ?? []))];
    const awardMethods = await this.reader.findCodeReferences(handle, ids);
    return { businesses, linked, roundSummaryBuildId, facts, passPeriods, awardMethods };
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
      if (ledgerShareOf(read.passPeriods, fact.openedAt) === "before-pass" && !withBeforePass) continue;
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

/** 관측되지 않은 낙찰방식은 null이다. 코드 값 id가 있는데 참조가 없으면 같은 스냅샷이 어긋난 것이라 모름(null)으로 둔다(AGENTS 3). */
function awardMethodOf(fact: AuctionLedgerFactRecord, references: ReadonlyMap<bigint, CodeReferenceRecord>): CodeReferenceRecord | null {
  const id = fact.awardMethodCodeValueId ?? null;
  return id === null ? null : references.get(id) ?? null;
}

/**
 * 기관 화면의 "지난 N달"이다 — 이번 KST 달을 포함해 거슬러 N달. 학교 상세의 장부·머리 요약·자주 넣는 업체·내 성적이 이 한 식을 써서 같은
 * 공고를 센다(#933).
 */
export function organizationLedgerWindow(months: number, asOf: Temporal.Instant): AuctionLedgerRecord["window"] {
  const throughMonth = kstMonthOf(asOf);
  return { fromMonth: shiftKstMonth(throughMonth, 1 - months), throughMonth };
}

/** 창의 개찰 시각 범위다. 아직 개찰하지 않은 회차(예정 개찰 시각만 있는 회차)는 결과가 없어 끝을 지금으로 자른다. */
export function ledgerOpenedRange(
  window: AuctionLedgerRecord["window"],
  asOf: Temporal.Instant,
): { readonly openedFrom: Temporal.Instant; readonly openedBefore: Temporal.Instant } {
  return {
    openedFrom: monthStart(window.fromMonth),
    openedBefore: earlier(monthStart(shiftKstMonth(window.throughMonth, 1)), asOf),
  };
}

function windowOf(scope: AuctionLedgerScope, asOf: Temporal.Instant): AuctionLedgerRecord["window"] {
  if (scope.kind === "organization") return organizationLedgerWindow(scope.months, asOf);
  const span = kstMonthSpan(scope.fromMonth, scope.throughMonth);
  if (span < 1 || span > MAX_AUCTION_LEDGER_MONTHS) throw new AuctionLedgerWindowInvalid(scope.fromMonth, scope.throughMonth);
  return { fromMonth: scope.fromMonth, throughMonth: scope.throughMonth };
}
