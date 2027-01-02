/**
 * @module 책임: 운영자가 계정의 자리를 보고 넣고 빼는 use case와, 고를 수 있는 지역과 이미 든 계정을 함께 보는 use case, 그 실패 타입을 소유한다
 * (ADR 0152).
 *
 * 같은 자리에 다른 계정이 있어도 거절하지 않는다. 겹침을 막는 대신 누가 있는지를 응답에 싣는다(결정 3).
 */
import { maxAccountSeatChanges, type AuctionItemAtom } from "@eatbid/contracts";
import { isSeatArea, seatAreaCodeOf, seatAreasOfNotice, type Clock, type Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorCustomerNameRecord } from "../../../account/application/operator-customer-reader";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";
import type { EligibilityAreaReader, EligibilityAreaYearCountsRecord } from "../../../procurement/application/eligibility-area-reader";
import type { PassTaskReader } from "../../application/pass-task-reader";
import { kstDateOf } from "../../domain/account-pass-period";
import type { AccountSeatChangeRecord, AccountSeatRecord, AccountSeatStore } from "./account-seat-store";

/** 자리 하나에 든 계정 하나다. `accountSeatId`로 이 계정을 이 자리에서 뺀다. */
export interface SeatAccount {
  readonly accountSeatId: bigint;
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  /** 지금 이용권이 살아 있는가다. */
  readonly active: boolean;
  readonly addedAt: Temporal.Instant;
}

export interface AccountSeatsView {
  readonly workspaceId: bigint;
  readonly seats: readonly (AccountSeatRecord & { readonly otherAccounts: readonly SeatAccount[] })[];
  /** 최근 것부터 상한까지다. 더 있으면 `changesTruncated`가 참이다. */
  readonly changes: readonly AccountSeatChangeRecord[];
  readonly changesTruncated: boolean;
  readonly asOf: Temporal.Instant;
}

export interface OccupiedSeat {
  readonly areaCodeValueId: bigint;
  readonly item: AuctionItemAtom;
  readonly accounts: readonly SeatAccount[];
}

export interface SeatAreaAuctionCount {
  readonly areaCodeValueId: bigint;
  /** 0은 그 시군구를 적은 공고가 없었다는 뜻이다. 도 `전체`로 열린 공고는 `wholeSido`가 따로 센다. */
  readonly auctionCount: number;
  /**
   * 이 자리에 따로 열리는 시도 `전체` 공고다. 없으면 null이다. 시도 하나가 자리인 곳의 자기 `전체`는 위의 수를 고르는 코드에 들고, 그런 곳 가운데 광주에만
   * 전남광주 `전체`가 따로 열린다.
   */
  readonly wholeSido: { readonly area: CodeReferenceRecord; readonly auctionCount: number } | null;
}

/** 자리 지역마다 최근 12달 공고 수다. 고를 수 있는 지역을 모두 담는다. */
export interface SeatAuctionCounts extends Omit<EligibilityAreaYearCountsRecord, "areas"> {
  readonly areas: readonly SeatAreaAuctionCount[];
}

export interface SeatsView {
  readonly areaGroups: readonly { readonly sido: CodeReferenceRecord; readonly areas: readonly CodeReferenceRecord[] }[];
  readonly occupied: readonly OccupiedSeat[];
  /** mart의 활성 build가 없거나 그 build에 12달 줄이 하나도 없으면 null이다. */
  readonly auctionCounts: SeatAuctionCounts | null;
  readonly asOf: Temporal.Instant;
}

export class AccountSeatsUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Account seat store is unavailable", { cause });
    this.name = "AccountSeatsUnavailable";
  }
}

/** 계정이 없거나 그 계정의 자리가 아니다. */
export class AccountSeatNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Account or its seat is not found");
    this.name = "AccountSeatNotFound";
  }
}

/** 자리로 고를 수 없는 지역이다. 시군구로 나누는 도의 `전체`, 시도 하나로 묶이는 구와 군, 다른 코드 체계의 값, 없는 값이 여기에 든다. */
export class SeatAreaNotSelectable extends Error {
  readonly code = "VALIDATION_ERROR" as const;

  constructor() {
    super("Area cannot be used as a seat");
    this.name = "SeatAreaNotSelectable";
  }
}

interface SeatAreas {
  readonly groups: SeatsView["areaGroups"];
  /** 시도마다의 `전체` 코드다. 고를 자리가 없는 시도도 든다. 옛 전남 `전체`가 그렇다. */
  readonly sidos: readonly CodeReferenceRecord[];
}

interface StoredSeats {
  readonly current: readonly AccountSeatRecord[];
  readonly changes: readonly AccountSeatChangeRecord[];
}

/**
 * 코드마다 센 수를 자리마다 하나로 줄인다. 자리 하나에 드는 코드들은 같은 공고에 함께 나오는 일이 많아 더하면 부풀고(광주 다섯 구는 다섯 배), 그래서 가장 많은
 * 코드의 수를 쓴다.
 */
function seatAuctionCounts({ groups, sidos }: SeatAreas, counts: EligibilityAreaYearCountsRecord): SeatAuctionCounts {
  const largest = new Map<string, number>();
  for (const { code, auctionCount } of counts.areas) {
    const seat = seatAreaCodeOf(code);
    if (seat !== null) largest.set(seat, Math.max(largest.get(seat) ?? 0, auctionCount));
  }
  const countOf = new Map(counts.areas.map(({ code, auctionCount }) => [code, auctionCount]));
  return {
    ...counts,
    areas: groups.flatMap((group) => group.areas).map((area) => ({
      areaCodeValueId: area.codeValueId,
      auctionCount: largest.get(area.code) ?? 0,
      wholeSido: wholeSidoOf(area.code, sidos, countOf),
    })),
  };
}

/**
 * 이 자리에 따로 열리는 시도 `전체`와 그 공고 수다. 어느 자리에 열리는지는 공고를 자리로 거를 때와 같은 규칙에 묻는다. 전남광주의 시군처럼 `전체` 코드 둘이
 * 덮는 자리는 공고가 많은 코드 하나를 쓴다. 두 코드를 함께 적은 공고가 있어 더하면 두 번 센다. 수가 같으면 코드가 뒤인 지금 시도를 쓴다.
 */
function wholeSidoOf(
  seatCode: string,
  sidos: readonly CodeReferenceRecord[],
  countOf: ReadonlyMap<string, number>,
): SeatAreaAuctionCount["wholeSido"] {
  const opened = sidos
    .filter(({ code }) => seatAreaCodeOf(code) === null && opensAtSeat(code, seatCode))
    .map((area) => ({ area, auctionCount: countOf.get(area.code) ?? 0 }))
    .sort((left, right) => right.auctionCount - left.auctionCount || right.area.code.localeCompare(left.area.code));
  return opened[0] ?? null;
}

function opensAtSeat(areaCode: string, seatCode: string): boolean {
  const opened = seatAreasOfNotice([areaCode], [seatCode]);
  return opened.kind === "known" && opened.seatAreaCodes.length > 0;
}

const seatKey = (seat: Pick<AccountSeatRecord, "area" | "item">) => `${seat.area.codeValueId}:${seat.item}`;

export class AdministerAccountSeats {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly unitOfWork: UnitOfWork,
    private readonly store: AccountSeatStore,
    private readonly areas: Pick<EligibilityAreaReader, "listAreas" | "yearCounts">,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
    private readonly passes: Pick<PassTaskReader, "standing">,
    private readonly clock: Clock,
  ) {}

  get(workspaceId: bigint): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound> {
    return this.found(async () => {
      const stored = await this.snapshot.run(async (transaction) =>
        await this.store.accountExists(transaction, workspaceId) ? await this.stored(transaction, workspaceId) : null);
      return stored === null ? null : await this.view(workspaceId, stored);
    });
  }

  add(input: {
    readonly workspaceId: bigint;
    readonly areaCodeValueIds: readonly bigint[];
    readonly items: readonly AuctionItemAtom[];
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound | SeatAreaNotSelectable> {
    return this.attempt(() => this.seatAreas()).pipe(
      Effect.flatMap(({ groups }) => {
        const selectable = new Set(groups.flatMap((group) => group.areas).map((area) => area.codeValueId));
        return input.areaCodeValueIds.every((id) => selectable.has(id)) ? Effect.void : Effect.fail(new SeatAreaNotSelectable());
      }),
      Effect.flatMap(() => this.changed(input.workspaceId, async (transaction) => {
        await this.store.add(transaction, { ...input, at: this.clock.now() });
        return true;
      })),
    );
  }

  remove(input: {
    readonly workspaceId: bigint;
    readonly accountSeatId: bigint;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound> {
    return this.changed(input.workspaceId, (transaction) => this.store.remove(transaction, { ...input, at: this.clock.now() }));
  }

  list(): Effect.Effect<SeatsView, AccountSeatsUnavailable> {
    return this.attempt(async () => {
      const [seatAreas, yearCounts, current] = await Promise.all([
        this.seatAreas(),
        this.areas.yearCounts(),
        this.snapshot.run((transaction) => this.store.current(transaction, null)),
      ]);
      const asOf = this.clock.now();
      const accountOf = await this.describe(current, asOf);
      const occupied = new Map<string, OccupiedSeat>();
      for (const seat of current) {
        const accounts = [...occupied.get(seatKey(seat))?.accounts ?? [], accountOf(seat)];
        occupied.set(seatKey(seat), { areaCodeValueId: seat.area.codeValueId, item: seat.item, accounts });
      }
      return {
        areaGroups: seatAreas.groups,
        occupied: [...occupied.values()],
        auctionCounts: yearCounts === null ? null : seatAuctionCounts(seatAreas, yearCounts),
        asOf,
      };
    });
  }

  private async seatAreas(): Promise<SeatAreas> {
    const { groups } = await this.areas.listAreas();
    return {
      groups: groups
        .map((group) => ({ sido: group.all, areas: [group.all, ...group.parts].filter((area) => isSeatArea(area.code)) }))
        .filter((group) => group.areas.length > 0),
      sidos: groups.map((group) => group.all),
    };
  }

  /** 쓰기를 커밋한 뒤에 새로 읽어 답한다. 같은 transaction에서 읽으면 두 운영자가 동시에 넣은 겹침이 두 응답 모두에서 빠진다. */
  private changed(workspaceId: bigint, change: (transaction: TransactionHandle) => Promise<boolean>) {
    return this.found(async () => {
      const changed = await this.unitOfWork.run(async (transaction) =>
        await this.store.accountExists(transaction, workspaceId) && await change(transaction));
      if (!changed) return null;
      return await this.view(workspaceId, await this.snapshot.run((transaction) => this.stored(transaction, workspaceId)));
    });
  }

  private async stored(transaction: TransactionHandle, workspaceId: bigint): Promise<StoredSeats> {
    return {
      current: await this.store.current(transaction, workspaceId),
      // 하나 더 읽어 잘렸는지를 안다.
      changes: await this.store.changes(transaction, workspaceId, maxAccountSeatChanges + 1),
    };
  }

  private found(work: () => Promise<AccountSeatsView | null>): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound> {
    return this.attempt(work).pipe(Effect.flatMap((view) => view === null ? Effect.fail(new AccountSeatNotFound()) : Effect.succeed(view)));
  }

  private async view(workspaceId: bigint, { current, changes }: StoredSeats): Promise<AccountSeatsView> {
    const asOf = this.clock.now();
    const seats = current.filter((seat) => seat.workspaceId === workspaceId).map((seat) => ({
      seat,
      others: current.filter((other) => other.workspaceId !== workspaceId && seatKey(other) === seatKey(seat)),
    }));
    const accountOf = await this.describe(seats.flatMap(({ others }) => others), asOf);
    return {
      workspaceId,
      seats: seats.map(({ seat, others }) => ({ ...seat, otherAccounts: others.map(accountOf) })),
      changes: changes.slice(0, maxAccountSeatChanges),
      changesTruncated: changes.length > maxAccountSeatChanges,
      asOf,
    };
  }

  /** 계정의 이름과 이용 중 여부를 한 번에 읽어, 자리마다 든 계정으로 바꾸는 함수를 돌려준다. */
  private async describe(seats: readonly AccountSeatRecord[], asOf: Temporal.Instant): Promise<(seat: AccountSeatRecord) => SeatAccount> {
    const ids = [...new Set(seats.map((seat) => seat.workspaceId))];
    const [names, standing] = await Promise.all([
      this.customers.describeCustomers(ids),
      this.passes.standing({ now: asOf, today: kstDateOf(asOf) }),
    ]);
    const active = new Set(standing.active);
    return ({ accountSeatId, workspaceId, addedAt }) => ({
      accountSeatId,
      workspaceId,
      name: names.get(workspaceId)?.name ?? { kind: "unnamed" },
      active: active.has(workspaceId),
      addedAt,
    });
  }

  private attempt<A>(work: () => Promise<A>): Effect.Effect<A, AccountSeatsUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new AccountSeatsUnavailable(cause) });
  }
}
