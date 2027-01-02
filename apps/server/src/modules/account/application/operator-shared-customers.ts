/**
 * @module 책임: 함께 넣은 고객(admin-ia README §5.2, spec §3)을 할 일 새 고객 요약·고객 화면 사업장 판·함께 넣은 공고 목록으로 묶는 use case를
 * 소유한다(ADR 0094 결정 5, #707).
 *
 * 공고 집합과 교집합은 procurement port가 센다. 여기서는 세는 고객(이용 중·끝난 지 14일 안·새 고객)을 정하고, 상대마다 이름과 상태를 붙이고,
 * 화면이 쓸 순서(함께 넣은 수가 많은 순)로 놓기만 한다. 세는 고객을 할 일의 업체 `우리 고객`과 같은 집합으로 두어야 두 화면이 같은 상대를 센다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { PassTaskReader } from "../../entitlement/application/pass-task-reader";
import type { AuctionLedgerWindow } from "../../procurement/application/auction-ledger-reader";
import type {
  SharedAttemptRecord,
  SharedBasisRecord,
  SharedBusinessRecord,
  SharedComparisonRecord,
  SharedCustomerReader,
  SharedPairRecord,
} from "../../procurement/application/shared-customer-reader";
import { kstMonthOf, kstMonthStart, shiftKstMonth, type KstMonth } from "../../procurement/domain/kst-month";
import { AccountDependencyUnavailable } from "./account-repository";
import type { OperatorCustomerNameRecord } from "./operator-customer-reader";
import type { OperatorTaskReader } from "./operator-task-reader";

const KST = "Asia/Seoul";
/** 지난 12개 달이다 — 이번 달을 포함하므로 11달 전 1일부터다. 업체 장부와 같은 창이라 같은 업체를 두 화면이 다르게 세지 않는다. */
const WINDOW_MONTHS = 12;

export type SharedStandingRecord = "active" | "ended" | "new";

export interface SharedCounterpartView {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  readonly standing: SharedStandingRecord;
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly label: string | null;
  readonly sharedCount: number;
  readonly ownAttemptCount: number;
  readonly counterpartAttemptCount: number;
  readonly ownBasis: SharedBasisRecord;
  readonly counterpartBasis: SharedBasisRecord;
  readonly lastSharedOn: Temporal.PlainDate;
}

/** 셀 수 없는 상대 사업장이다. 운영자가 누구인지 알고 그 고객 화면에서 지역을 정할 수 있게 이름을 붙인다. */
export interface SharedUncountableView {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  readonly standing: SharedStandingRecord;
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
}

export type SharedSummaryView =
  | { readonly state: "uncountable" }
  | {
    readonly state: "counted";
    readonly top: SharedCounterpartView | null;
    readonly otherCount: number;
    readonly uncountableCount: number;
  };

export interface SharedBusinessView {
  readonly registeredBusinessId: bigint;
  readonly basis: SharedBasisRecord | null;
  readonly attemptCount: number;
  readonly counterparts: readonly SharedCounterpartView[];
  readonly counterpartCount: number;
  readonly uncountableCounterparts: readonly SharedUncountableView[];
  readonly uncountableCount: number;
}

export interface SharedWindowView {
  readonly asOf: Temporal.Instant;
  readonly fromMonth: KstMonth;
  readonly throughMonth: KstMonth;
}

export class OperatorCustomerNotFound {
  readonly _tag = "OperatorCustomerNotFound";
}

export class OperatorSharedBusinessNotFound {
  readonly _tag = "OperatorSharedBusinessNotFound";
}

/** 상대가 대상 고객 자신이면 세지 않는 쌍이라 목록이 늘 비어 있다. 빈 목록 대신 요청이 틀렸다고 말한다. */
export class OperatorSharedSelfCounterpart {
  readonly _tag = "OperatorSharedSelfCounterpart";
}

export type Counted = ReadonlyMap<bigint, SharedStandingRecord>;

export function windowOf(asOf: Temporal.Instant): { readonly window: AuctionLedgerWindow; readonly view: SharedWindowView } {
  const throughMonth = kstMonthOf(asOf);
  const fromMonth = shiftKstMonth(throughMonth, -(WINDOW_MONTHS - 1));
  return { window: { openedFrom: kstMonthStart(fromMonth), openedBefore: asOf }, view: { asOf, fromMonth, throughMonth } };
}

/** 함께 넣은 수가 많은 순, 같으면 상대 쪽 비율이 큰 순(이득을 더 잃는 쪽), 그다음 사업장 번호 순이다. */
export function byWeight(left: SharedCounterpartView, right: SharedCounterpartView): number {
  if (left.sharedCount !== right.sharedCount) return right.sharedCount - left.sharedCount;
  const leftRatio = left.sharedCount / left.counterpartAttemptCount;
  const rightRatio = right.sharedCount / right.counterpartAttemptCount;
  if (leftRatio !== rightRatio) return rightRatio - leftRatio;
  return left.registeredBusinessId < right.registeredBusinessId ? -1 : 1;
}

/**
 * 같은 업체가 두 계정에 있는 쌍은 세지 않는다(ADR 0089 결정 5). 업체를 못 찾은 번호끼리도 사업자번호가 같으면 같은 업체다. SQL의 쌍 조건과
 * 같은 판정을 셀 수 없는 상대 세기에도 쓴다.
 */
export function sameFirm(left: SharedBusinessRecord, right: SharedBusinessRecord): boolean {
  return left.businessNumber === right.businessNumber
    || (left.supplierPartyId !== null && left.supplierPartyId === right.supplierPartyId);
}

interface WithBusinessNumber {
  readonly businessNumber: string;
}

/** `rows`는 계정마다 한 줄이고 `count`는 서로 다른 사업자번호의 수다. */
interface Firms<Row> {
  readonly rows: readonly Row[];
  readonly count: number;
}

/**
 * 사업자번호마다 한 곳으로 센다(#1709). 한 번호를 계정 여럿이 등록했으면 처음 나온 줄에 이어 놓아 화면이 한 곳으로 묶는다. 상한을 넘는 곳은 계정을 나누지
 * 않고 통째로 뺀다. 계정 하나만 남으면 나머지가 없는 것으로 읽힌다.
 */
export function perBusinessNumber<Row extends WithBusinessNumber>(rows: readonly Row[], limit: number): Firms<Row> {
  const firms = new Map<string, Row[]>();
  for (const row of rows) {
    const firm = firms.get(row.businessNumber);
    if (firm === undefined) firms.set(row.businessNumber, [row]);
    else firm.push(row);
  }
  const shown: Row[] = [];
  for (const firm of firms.values()) {
    if (shown.length + firm.length > limit) break;
    shown.push(...firm);
  }
  return { rows: shown, count: firms.size };
}

/**
 * 센 상대와 셀 수 없는 상대를 곳마다 묶는다. 같은 번호의 계정이라도 넣을 지역은 계정마다 정하므로, 한 계정은 세고 다른 계정은 셀 수 없을 때가 있다.
 * 이미 센 곳을 셀 수 없는 쪽에 또 적지 않는다.
 */
export function counterpartFirms<Counted extends WithBusinessNumber, Uncountable extends WithBusinessNumber>(
  counted: readonly Counted[],
  uncountable: readonly Uncountable[],
  limit: number,
): { readonly counted: Firms<Counted>; readonly uncountable: Firms<Uncountable> } {
  const countedNumbers = new Set(counted.map((row) => row.businessNumber));
  return {
    counted: perBusinessNumber(counted, limit),
    uncountable: perBusinessNumber(uncountable.filter((row) => !countedNumbers.has(row.businessNumber)), limit),
  };
}

/** 요약의 `외 N곳`과 셀 수 없음은 고객 수다 — 같은 줄의 같은 사업자번호 고객 수와 단위를 맞춘다. */
function customerCount(workspaceIds: readonly bigint[]): number {
  return new Set(workspaceIds).size;
}

export class OperatorSharedCustomers {
  constructor(
    private readonly reader: SharedCustomerReader,
    private readonly tasks: OperatorTaskReader,
    private readonly passes: PassTaskReader,
    private readonly clock: Clock,
    private readonly counterpartLimit: number,
  ) {}

  /** 세는 고객과 그 상태다. 이용 중과 새 고객은 겹치지 않는다(새 고객은 이용권 이력이 없다). */
  async counted(asOf: Temporal.Instant): Promise<Counted> {
    return (await this.countedWithEnds(asOf)).counted;
  }

  /** 세는 고객과 이용권이 있는 고객의 마지막 기간 끝이다. 업체 화면 `우리 고객` 줄이 만료일을 함께 쓴다(#712). */
  async countedWithEnds(asOf: Temporal.Instant): Promise<{
    readonly counted: Counted;
    readonly endsAt: ReadonlyMap<bigint, Temporal.Instant>;
  }> {
    const today = asOf.toZonedDateTimeISO(KST).toPlainDate();
    const [newIds, standing] = await Promise.all([this.tasks.newCustomerIds(), this.passes.standing({ now: asOf, today })]);
    const counted = new Map<bigint, SharedStandingRecord>();
    for (const id of standing.recentlyEnded) counted.set(id, "ended");
    for (const id of newIds) counted.set(id, "new");
    for (const id of standing.active) counted.set(id, "active");
    return { counted, endsAt: standing.endsAt };
  }

  /** 할 일 새 고객 줄마다의 요약이다. 그 고객의 사업장 가운데 하나라도 공고 집합이 있으면 센다. */
  async summaries(
    targetWorkspaceIds: readonly bigint[],
    asOf: Temporal.Instant,
    counted: Counted,
  ): Promise<ReadonlyMap<bigint, SharedSummaryView>> {
    const { comparison, views } = await this.compare(targetWorkspaceIds, asOf, counted);
    return new Map(targetWorkspaceIds.map((workspaceId): [bigint, SharedSummaryView] => {
      const own = comparison.businesses.filter((business) => business.workspaceId === workspaceId);
      if (!own.some((business) => business.basis !== null)) return [workspaceId, { state: "uncountable" }];
      const counterparts = views.filter((view) => own.some((business) => business.registeredBusinessId === view.target));
      const ranked = counterparts.map((view) => view.counterpart).sort(byWeight);
      const top = ranked[0] ?? null;
      const others = ranked.filter((view) => view.workspaceId !== top?.workspaceId).map((view) => view.workspaceId);
      return [workspaceId, {
        state: "counted",
        top,
        otherCount: customerCount(others),
        uncountableCount: customerCount(uncountableCounterparts(comparison.businesses, own, counted).map((other) => other.workspaceId)),
      }];
    }));
  }

  /** 고객 화면: 그 고객의 살아 있는 사업장마다 판이다. 고객이 없으면 실패다. */
  forCustomer(workspaceId: bigint): Effect.Effect<
    { readonly window: SharedWindowView; readonly businesses: readonly SharedBusinessView[] },
    AccountDependencyUnavailable | OperatorCustomerNotFound
  > {
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        const [exists, counted] = await Promise.all([this.tasks.describeCustomers([workspaceId]), this.counted(asOf)]);
        if (!exists.has(workspaceId)) return null;
        const { comparison, views, names } = await this.compare([workspaceId], asOf, counted);
        const own = comparison.businesses.filter((business) => business.workspaceId === workspaceId);
        return {
          window: windowOf(asOf).view,
          businesses: own.map((business): SharedBusinessView => {
            const ranked = views
              .filter((view) => view.target === business.registeredBusinessId)
              .map((view) => view.counterpart)
              .sort(byWeight);
            // 대상이 셀 수 없으면 상대도 셀 수 없음으로 늘어놓지 않는다 — 먼저 할 일은 이 사업장의 지역을 정하는 것이다.
            const uncountable = business.basis === null ? [] : uncountableCounterparts(comparison.businesses, [business], counted);
            const firms = counterpartFirms(ranked, uncountable, this.counterpartLimit);
            return {
              registeredBusinessId: business.registeredBusinessId,
              basis: business.basis,
              attemptCount: business.attemptCount,
              counterparts: firms.counted.rows,
              counterpartCount: firms.counted.count,
              uncountableCounterparts: firms.uncountable.rows.map((other) => ({
                workspaceId: other.workspaceId,
                name: names(other.workspaceId),
                standing: counted.get(other.workspaceId) ?? "new",
                registeredBusinessId: other.registeredBusinessId,
                businessNumber: other.businessNumber,
              })),
              uncountableCount: firms.uncountable.count,
            };
          }),
        };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((found) => found === null ? Effect.fail(new OperatorCustomerNotFound()) : Effect.succeed(found)));
  }

  /** 함께 넣은 공고 목록이다. 대상 사업장이 그 고객의 살아 있는 사업장이 아니면 실패다. */
  attempts(input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly limit: number;
  }): Effect.Effect<
    {
      readonly window: SharedWindowView;
      readonly basis: SharedBasisRecord | null;
      readonly byArea: boolean;
      readonly total: number;
      readonly rows: readonly SharedAttemptRecord[];
    },
    AccountDependencyUnavailable | OperatorCustomerNotFound | OperatorSharedBusinessNotFound | OperatorSharedSelfCounterpart
  > {
    if (input.counterpartWorkspaceId === input.workspaceId) return Effect.fail(new OperatorSharedSelfCounterpart());
    return Effect.tryPromise({
      try: async () => {
        const asOf = this.clock.now();
        const { window, view } = windowOf(asOf);
        const [exists, counted] = await Promise.all([this.tasks.describeCustomers([input.workspaceId]), this.counted(asOf)]);
        // 상대가 세는 고객이 아니면(없는 계정·오래전에 끝난 고객) 0건이 아니라 없는 상대다 — 판에 나오지 않는 상대의 목록은 만들지 않는다.
        if (!exists.has(input.workspaceId) || !counted.has(input.counterpartWorkspaceId)) return new OperatorCustomerNotFound();
        const comparison = await this.reader.compare({
          targetWorkspaceIds: [input.workspaceId],
          counterpartWorkspaceIds: [input.counterpartWorkspaceId],
          window,
        });
        const target = comparison.businesses.find((business) =>
          business.workspaceId === input.workspaceId && business.registeredBusinessId === input.registeredBusinessId);
        if (target === undefined) return new OperatorSharedBusinessNotFound();
        const counterparts = comparison.businesses.filter((business) =>
          business.workspaceId === input.counterpartWorkspaceId && !sameFirm(target, business) && business.basis !== null);
        const found = target.basis === null
          ? { total: 0, rows: [] }
          : await this.reader.attempts({
            registeredBusinessId: input.registeredBusinessId,
            counterpartWorkspaceId: input.counterpartWorkspaceId,
            window,
            limit: input.limit,
          });
        return {
          window: view,
          basis: target.basis,
          byArea: target.basis === "areas" || counterparts.some((business) => business.basis === "areas"),
          ...found,
        };
      },
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((found) =>
      found instanceof OperatorCustomerNotFound || found instanceof OperatorSharedBusinessNotFound
        ? Effect.fail(found)
        : Effect.succeed(found)));
  }

  /** 대상 계정들과 세는 고객 사이의 쌍을 세고, 쌍마다 상대 이름·상태를 붙인다. 대상 자신은 상대에서 빠진다(SQL이 같은 계정 쌍을 세지 않음). */
  private async compare(
    targetWorkspaceIds: readonly bigint[],
    asOf: Temporal.Instant,
    counted: Counted,
  ): Promise<{
    readonly comparison: SharedComparisonRecord;
    readonly views: readonly { readonly target: bigint; readonly counterpart: SharedCounterpartView }[];
    readonly names: (workspaceId: bigint) => OperatorCustomerNameRecord;
  }> {
    const comparison = await this.reader.compare({
      targetWorkspaceIds,
      counterpartWorkspaceIds: [...counted.keys()],
      window: windowOf(asOf).window,
    });
    const businesses = new Map(comparison.businesses.map((business) => [business.registeredBusinessId, business]));
    // 이름은 함께 넣은 상대와 셀 수 없는 상대 모두에 붙는다. 대상 계정은 상대가 아니므로 묻지 않는다.
    const targets = new Set(targetWorkspaceIds);
    const nameIds = [...new Set(comparison.businesses.map((business) => business.workspaceId))].filter((id) => !targets.has(id));
    const described = nameIds.length === 0 ? new Map() : await this.tasks.describeCustomers(nameIds);
    const names = (id: bigint): OperatorCustomerNameRecord => described.get(id)?.name ?? { kind: "unnamed" };
    const views = comparison.pairs.flatMap((pair) => {
      const view = counterpartView(pair, businesses, counted, names);
      return view === null ? [] : [{ target: pair.targetBusinessId, counterpart: view }];
    });
    return { comparison, views, names };
  }
}

export function counterpartView(
  pair: SharedPairRecord,
  businesses: ReadonlyMap<bigint, SharedBusinessRecord>,
  counted: Counted,
  nameOf: (workspaceId: bigint) => OperatorCustomerNameRecord,
): SharedCounterpartView | null {
  const target = businesses.get(pair.targetBusinessId);
  const counterpart = businesses.get(pair.counterpartBusinessId);
  const standing = counterpart === undefined ? undefined : counted.get(counterpart.workspaceId);
  // 교집합이 있으면 양쪽 집합이 있다. 없으면 SQL과 이 묶기가 어긋난 것이라 줄을 만들지 않는다.
  if (target?.basis == null || counterpart?.basis == null || standing === undefined) return null;
  return {
    workspaceId: counterpart.workspaceId,
    name: nameOf(counterpart.workspaceId),
    standing,
    registeredBusinessId: counterpart.registeredBusinessId,
    businessNumber: counterpart.businessNumber,
    label: counterpart.label,
    sharedCount: pair.sharedCount,
    ownAttemptCount: target.attemptCount,
    counterpartAttemptCount: counterpart.attemptCount,
    ownBasis: target.basis,
    counterpartBasis: counterpart.basis,
    lastSharedOn: pair.lastSharedAt.toZonedDateTimeISO(KST).toPlainDate(),
  };
}

/** 세는 고객 가운데 다른 계정·다른 업체인데 공고 집합이 없어 셀 수 없는 사업장이다. 0건(셌는데 없음)과 따로 말한다. */
export function uncountableCounterparts(
  all: readonly SharedBusinessRecord[],
  own: readonly SharedBusinessRecord[],
  counted: Counted,
): readonly SharedBusinessRecord[] {
  const ownWorkspaces = new Set(own.map((business) => business.workspaceId));
  return all.filter((business) =>
    business.basis === null
    && counted.has(business.workspaceId)
    && !ownWorkspaces.has(business.workspaceId)
    && !own.every((target) => sameFirm(target, business)));
}
