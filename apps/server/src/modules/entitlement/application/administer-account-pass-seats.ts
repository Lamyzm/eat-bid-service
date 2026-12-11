/**
 * @module 책임: 이용권을 쓰는 도중 운영자가 계정의 자리를 조회·더하기·빼기 하는 use case를 소유한다(ADR 0116 결정 1·2, PDR-0029 결정 2·3).
 *
 * 이용권 command와 나눈 이유는 바뀌는 이유가 달라서다 — 이 셋은 이용권 줄을 쓰지 않고 자리 줄만 쓴다. 기간을 읽는 규칙은 이용권 command와
 * 같은 모듈(`account-pass-history`)을 써서 자리 끝이 이용권 끝과 어긋나지 않게 한다. 인가(운영자인가)는 controller의 guard가 진다.
 */
import { Effect } from "effect";
import type { Clock, Temporal } from "@eatbid/domain";

import { isBefore, liveEndsAt, liveSeats } from "./account-pass-history";
import {
  AccountPassUnavailable,
  AccountPassWorkspaceNotFound,
  SeatTakenInRace,
  type AccountPassActor,
  type AccountPassStore,
  type LockedAccountPasses,
  type SeatRemovalReasonRecord,
  type SeatTarget,
  type StoredSeat,
} from "./account-pass-store";
import type { AccountPassRejectionRecord } from "./administer-account-passes";

export interface OperatorAccountPassSeatsView {
  readonly workspaceId: bigint;
  readonly seats: readonly StoredSeat[];
  readonly asOf: Temporal.Instant;
}

export type AccountPassSeatCommandOutcome =
  | { readonly kind: "saved"; readonly seats: OperatorAccountPassSeatsView }
  | { readonly kind: "rejected"; readonly rejection: AccountPassRejectionRecord };

type SeatWork = (locked: LockedAccountPasses, actor: AccountPassActor) => Promise<AccountPassRejectionRecord | null>;

export class AdministerAccountPassSeats {
  constructor(
    private readonly passes: AccountPassStore,
    private readonly clock: Clock,
  ) {}

  read(workspaceId: bigint): Effect.Effect<OperatorAccountPassSeatsView, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    const asOf = this.clock.now();
    return this.store(() => this.passes.readSeats(workspaceId)).pipe(
      Effect.flatMap((seats) => seats === null
        ? Effect.fail(new AccountPassWorkspaceNotFound())
        : Effect.succeed({ workspaceId, seats, asOf })),
    );
  }

  /**
   * 지금부터 그 계정 이용권의 마지막 끝까지 자리 하나를 더한다. 이미 가진 자리면 쓰지 않고 `seat-already-held`로 답한다 — 겹침 금지 제약에
   * 계정 구분이 없어 같은 계정끼리도 겹침으로 거절되기 때문이다(ADR 0116 결정 1).
   */
  add(input: { readonly actorPrincipalId: bigint; readonly workspaceId: bigint; readonly seat: SeatTarget; readonly memo: string | null }): Effect.Effect<
    AccountPassSeatCommandOutcome,
    AccountPassUnavailable | AccountPassWorkspaceNotFound
  > {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) => {
      const endsAt = liveEndsAt(locked.history, actor.at);
      if (endsAt === null) return { reason: "no-active-pass" };
      const resolution = await locked.resolveSeats([input.seat]);
      if (resolution.kind === "region-not-eligibility-area") return { reason: resolution.kind, regionCodeValueId: resolution.regionCodeValueId };
      if (resolution.kind === "item-not-observed") return { reason: resolution.kind, item: resolution.item };
      const seats = resolution.seats;
      const held = liveSeats(locked.seats, actor.at).some((own) => seats.some((seat) =>
        own.regionCodeValueId === seat.regionCodeValueId && own.itemCodeValueId === seat.itemCodeValueId));
      if (held) return { reason: "seat-already-held" };
      const conflicts = await locked.seatConflicts({ seats, startsAt: actor.at, endsAt, except: [] });
      if (conflicts.length > 0) return { reason: "seat-taken", conflicts };
      await locked.openSeats({ seats, startsAt: actor.at, endsAt, reason: "seat-added", memo: input.memo, actor });
      return null;
    });
  }

  /** 살아 있는 자리 줄 하나의 끝을 지금으로 자른다. 시작 전인 줄은 시작 시각으로 비운다. */
  remove(input: {
    readonly actorPrincipalId: bigint;
    readonly workspaceId: bigint;
    readonly marketSeatId: bigint;
    readonly reason: SeatRemovalReasonRecord;
    readonly memo: string | null;
  }): Effect.Effect<AccountPassSeatCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) => {
      const seat = liveSeats(locked.seats, actor.at).find((candidate) => candidate.marketSeatId === input.marketSeatId);
      if (seat === undefined) return { reason: "seat-ended" };
      const nextEndsAt = isBefore(actor.at, seat.startsAt) ? seat.startsAt : actor.at;
      await locked.moveSeatEnds({
        changes: [{ marketSeatId: seat.marketSeatId, previousEndsAt: seat.endsAt, nextEndsAt }],
        kind: "revoked",
        reason: input.reason,
        memo: input.memo,
        actor,
      });
      return null;
    });
  }

  private single(
    actorPrincipalId: bigint,
    workspaceId: bigint,
    work: SeatWork,
  ): Effect.Effect<AccountPassSeatCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    const actor = { principalId: actorPrincipalId, at: this.clock.now() };
    return this.store(async () => {
      try {
        return await this.passes.change([workspaceId], async (lockedById) => {
          const locked = lockedById.get(workspaceId);
          return locked === undefined ? undefined : await work(locked, actor);
        });
      } catch (error) {
        // 미리 읽은 뒤 다른 운영자가 같은 자리를 먼저 썼다. 되돌려진 바깥에서 지금 주인을 읽어 같은 거절로 답한다(ADR 0116 결정 2).
        if (!(error instanceof SeatTakenInRace)) throw error;
        const conflicts = await this.passes.seatConflicts(error.attempt);
        if (conflicts.length === 0) throw error;
        return { reason: "seat-taken", conflicts } satisfies AccountPassRejectionRecord;
      }
    }).pipe(
      Effect.flatMap((rejection) => {
        if (rejection === undefined) return Effect.fail(new AccountPassWorkspaceNotFound());
        if (rejection !== null) return Effect.succeed<AccountPassSeatCommandOutcome>({ kind: "rejected", rejection });
        return this.read(workspaceId).pipe(Effect.map((seats): AccountPassSeatCommandOutcome => ({ kind: "saved", seats })));
      }),
    );
  }

  private store<A>(work: () => Promise<A>): Effect.Effect<A, AccountPassUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new AccountPassUnavailable(cause) });
  }
}
