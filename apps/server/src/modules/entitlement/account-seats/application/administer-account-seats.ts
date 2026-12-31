/**
 * @module 책임: 운영자가 계정의 자리를 보고 넣고 빼는 use case와, 고를 수 있는 지역과 이미 든 계정을 함께 보는 use case, 그 실패 타입을 소유한다
 * (ADR 0152).
 *
 * 같은 자리에 다른 계정이 있어도 거절하지 않는다. 겹침을 막는 대신 누가 있는지를 응답에 싣는다(결정 3).
 */
import { maxAccountSeatChanges, type AuctionItemAtom } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorCustomerNameRecord } from "../../../account/application/operator-customer-reader";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";
import type { EligibilityAreaReader } from "../../../procurement/application/eligibility-area-reader";
import type { PassTaskReader } from "../../application/pass-task-reader";
import { kstDateOf } from "../../domain/account-pass-period";
import { seatAreasOf } from "../domain/seat-area";
import type { AccountSeatChangeRecord, AccountSeatRecord, AccountSeatStore } from "./account-seat-store";

export interface SeatAccount {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
  /** 지금 이용권이 살아 있는가다. */
  readonly active: boolean;
}

export interface AccountSeatsView {
  readonly workspaceId: bigint;
  readonly seats: readonly (AccountSeatRecord & { readonly otherAccounts: readonly SeatAccount[] })[];
  readonly changes: readonly AccountSeatChangeRecord[];
  readonly asOf: Temporal.Instant;
}

export interface OccupiedSeat {
  readonly areaCodeValueId: bigint;
  readonly item: AuctionItemAtom;
  readonly accounts: readonly SeatAccount[];
}

export interface SeatsView {
  readonly areaGroups: readonly { readonly sido: CodeReferenceRecord; readonly areas: readonly CodeReferenceRecord[] }[];
  readonly occupied: readonly OccupiedSeat[];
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

/** 자리로 고를 수 없는 지역이다. 시군구로 나누는 시도의 `전체`, 다른 코드 체계의 값, 없는 값이 여기에 든다. */
export class SeatAreaNotSelectable extends Error {
  readonly code = "VALIDATION_ERROR" as const;

  constructor() {
    super("Area cannot be used as a seat");
    this.name = "SeatAreaNotSelectable";
  }
}

interface StoredSeats {
  readonly current: readonly AccountSeatRecord[];
  readonly changes: readonly AccountSeatChangeRecord[];
}

const seatKey = (seat: Pick<AccountSeatRecord, "area" | "item">) => `${seat.area.codeValueId}:${seat.item}`;

export class AdministerAccountSeats {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly unitOfWork: UnitOfWork,
    private readonly store: AccountSeatStore,
    private readonly areas: Pick<EligibilityAreaReader, "listAreas">,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
    private readonly passes: Pick<PassTaskReader, "standing">,
    private readonly clock: Clock,
  ) {}

  get(workspaceId: bigint): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound> {
    return this.found(workspaceId, () => this.snapshot.run(async (transaction) =>
      await this.store.workspaceExists(transaction, workspaceId) ? await this.stored(transaction, workspaceId) : null));
  }

  add(input: {
    readonly workspaceId: bigint;
    readonly areaCodeValueIds: readonly bigint[];
    readonly items: readonly AuctionItemAtom[];
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<AccountSeatsView, AccountSeatsUnavailable | AccountSeatNotFound | SeatAreaNotSelectable> {
    return this.attempt(() => this.areaGroups()).pipe(
      Effect.flatMap((groups) => {
        const selectable = new Set(groups.flatMap((group) => group.areas).map((area) => area.codeValueId));
        return input.areaCodeValueIds.every((id) => selectable.has(id)) ? Effect.void : Effect.fail(new SeatAreaNotSelectable());
      }),
      Effect.flatMap(() => this.changed(input.workspaceId, async (transaction) => {
        // 시각은 잠근 뒤에 읽는다. 먼저 읽으면 기다리는 동안 앞선 변경보다 이른 때로 남는다.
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
      const [areaGroups, current] = await Promise.all([
        this.areaGroups(),
        this.snapshot.run((transaction) => this.store.current(transaction)),
      ]);
      const asOf = this.clock.now();
      const accountOf = await this.describe(current.map((seat) => seat.workspaceId), asOf);
      const occupied = new Map<string, OccupiedSeat>();
      for (const seat of current) {
        const accounts = [...occupied.get(seatKey(seat))?.accounts ?? [], accountOf(seat.workspaceId)];
        occupied.set(seatKey(seat), { areaCodeValueId: seat.area.codeValueId, item: seat.item, accounts });
      }
      return { areaGroups, occupied: [...occupied.values()], asOf };
    });
  }

  private async areaGroups(): Promise<SeatsView["areaGroups"]> {
    return (await this.areas.listAreas()).groups
      .map((group) => ({ sido: group.all, areas: seatAreasOf(group) }))
      .filter((group) => group.areas.length > 0);
  }

  private changed(workspaceId: bigint, change: (transaction: TransactionHandle) => Promise<boolean>) {
    return this.found(workspaceId, () => this.unitOfWork.run(async (transaction) => {
      if (!await this.store.lockWorkspace(transaction, workspaceId)) return null;
      return await change(transaction) ? await this.stored(transaction, workspaceId) : null;
    }));
  }

  private async stored(transaction: TransactionHandle, workspaceId: bigint): Promise<StoredSeats> {
    return {
      current: await this.store.current(transaction),
      changes: await this.store.changes(transaction, workspaceId, maxAccountSeatChanges),
    };
  }

  private found(workspaceId: bigint, read: () => Promise<StoredSeats | null>) {
    return this.attempt(async () => {
      const stored = await read();
      return stored === null ? null : await this.view(workspaceId, stored);
    }).pipe(Effect.flatMap((view) => view === null ? Effect.fail(new AccountSeatNotFound()) : Effect.succeed(view)));
  }

  private async view(workspaceId: bigint, { current, changes }: StoredSeats): Promise<AccountSeatsView> {
    const asOf = this.clock.now();
    const seats = current.filter((seat) => seat.workspaceId === workspaceId).map((seat) => ({
      seat,
      others: current
        .filter((other) => other.workspaceId !== workspaceId && seatKey(other) === seatKey(seat))
        .map((other) => other.workspaceId),
    }));
    const accountOf = await this.describe(seats.flatMap(({ others }) => others), asOf);
    return { workspaceId, seats: seats.map(({ seat, others }) => ({ ...seat, otherAccounts: others.map(accountOf) })), changes, asOf };
  }

  private async describe(workspaceIds: readonly bigint[], asOf: Temporal.Instant): Promise<(workspaceId: bigint) => SeatAccount> {
    const ids = [...new Set(workspaceIds)];
    if (ids.length === 0) return (workspaceId) => ({ workspaceId, name: { kind: "unnamed" }, active: false });
    const [names, standing] = await Promise.all([
      this.customers.describeCustomers(ids),
      this.passes.standing({ now: asOf, today: kstDateOf(asOf) }),
    ]);
    const active = new Set(standing.active);
    return (workspaceId) => ({ workspaceId, name: names.get(workspaceId)?.name ?? { kind: "unnamed" }, active: active.has(workspaceId) });
  }

  private attempt<A>(work: () => Promise<A>): Effect.Effect<A, AccountSeatsUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new AccountSeatsUnavailable(cause) });
  }
}
