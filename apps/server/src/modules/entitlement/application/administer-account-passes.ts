/**
 * @module 책임: 운영자가 계정 이용권을 조회·발급·연장·일괄 연장·취소·해지하는 use case와 그 상태 전이 규칙을, 같은 transaction에서 자리 줄이
 * 이용권을 따라가는 규칙과 함께 소유한다(ADR 0089 결정 2, ADR 0116 결정 1·2).
 *
 * 여섯을 한 모듈에 두는 이유는 같은 이유로 바뀌기 때문이다 — "살아 있는 기간", "가장 나중 줄", "뒤에 해지가 있었나"를 모두 같은 줄 목록에서
 * 읽는다. 인가(운영자인가)는 controller의 guard가 진다.
 */
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import {
  cancelDeadline,
  nextPassPeriod,
  terminatedEnd,
  terminationCut,
  type AccountPassLength,
  type AccountPassTerminationPoint,
} from "../domain/account-pass-period";
import {
  counted,
  cutSeatEnds,
  extendedSeatEnds,
  isBefore,
  lastHeldSeats,
  lastTerminatedAt,
  latestCounted,
  liveEndsAt,
  remainingEndAfterCancel,
  uniqueSeats,
} from "./account-pass-history";
import {
  AccountPassUnavailable,
  AccountPassWorkspaceNotFound,
  SeatTakenInRace,
  type AccountPassActor,
  type AccountPassEventRecord,
  type AccountPassGrantReasonRecord,
  type AccountPassHistory,
  type AccountPassStore,
  type AccountPassTerminationReasonRecord,
  type LockedAccountPasses,
  type ResolvedSeat,
  type SeatConflict,
  type SeatItemRecord,
  type SeatTarget,
  type StoredAccountPass,
} from "./account-pass-store";

export { counted } from "./account-pass-history";

export type AccountPassRejectionRecord =
  | { readonly reason: "pass-active"; readonly endsAt: Temporal.Instant }
  | { readonly reason: "expiry-before-start" }
  | { readonly reason: "pass-ended" }
  | { readonly reason: "not-latest" }
  | { readonly reason: "cancel-deadline-passed"; readonly deadline: Temporal.Instant }
  | { readonly reason: "not-cancelable" }
  | { readonly reason: "no-active-pass" }
  | { readonly reason: "confirmation-mismatch" }
  | { readonly reason: "termination-in-past" }
  | { readonly reason: "termination-after-pass-end"; readonly endsAt: Temporal.Instant }
  | { readonly reason: "memo-required" }
  // 고른 자리를 그 기간에 다른 계정(또는 겹치는 자기 줄)이 가졌다. 걸린 자리 전부를 싣고, 이용권 줄도 쓰지 않는다(ADR 0116 결정 2).
  | { readonly reason: "seat-taken"; readonly conflicts: readonly SeatConflict[] }
  | { readonly reason: "seat-already-held" }
  | { readonly reason: "seat-ended" }
  | { readonly reason: "region-not-eligibility-area"; readonly regionCodeValueId: bigint }
  | { readonly reason: "item-not-observed"; readonly item: SeatItemRecord };

export interface AccountPassView extends StoredAccountPass {
  readonly cancelableUntil: Temporal.Instant | null;
}

export interface OperatorAccountPassView {
  readonly workspaceId: bigint;
  readonly passes: readonly AccountPassView[];
  readonly events: readonly AccountPassEventRecord[];
  readonly asOf: Temporal.Instant;
}

export type AccountPassCommandOutcome =
  | { readonly kind: "saved"; readonly accountPass: OperatorAccountPassView }
  | { readonly kind: "rejected"; readonly rejection: AccountPassRejectionRecord };

export type BulkExtensionItem =
  | { readonly kind: "extended"; readonly workspaceId: bigint; readonly previousEndsAt: Temporal.Instant; readonly endsAt: Temporal.Instant }
  | { readonly kind: "already-extended"; readonly workspaceId: bigint; readonly endsAt: Temporal.Instant }
  | { readonly kind: "rejected"; readonly workspaceId: bigint; readonly rejection: AccountPassRejectionRecord }
  | { readonly kind: "not-found"; readonly workspaceId: bigint };

interface GrantRequest {
  readonly actorPrincipalId: bigint;
  readonly workspaceId: bigint;
  readonly length: AccountPassLength;
  readonly reason: AccountPassGrantReasonRecord;
  readonly payerName: string | null;
  readonly memo: string | null;
  /**
   * 새 기간에 잡을 자리다. 비우면(`undefined`) 그 계정이 마지막으로 가졌던 자리를 다시 잡고, 없으면 자리 없이 준다. 빈 목록은 자리 없이
   * 주라는 뜻이다 — 운영자·시험 계정용이다(PDR-0029 결정 6).
   */
  readonly seats?: readonly SeatTarget[] | undefined;
}

export type CancelCheck =
  | { readonly kind: "cancelable"; readonly pass: StoredAccountPass; readonly deadline: Temporal.Instant }
  | { readonly kind: "rejected"; readonly rejection: AccountPassRejectionRecord };

/**
 * 취소는 계정의 가장 나중 줄만 무른다(admin-area §7.1). 옮겨 온 줄은 운영자가 연 것이 아니라 무를 대상이 아니고, 뒤에 해지가 있었던 줄은
 * 해지가 이미 닫았으므로 무르면 해지를 거꾸로 되살리는 셈이라 받지 않는다(해지에는 되돌리기가 없다).
 */
export function cancelCheck(history: AccountPassHistory, now: Temporal.Instant): CancelCheck {
  const latest = latestCounted(history);
  if (latest === null) return { kind: "rejected", rejection: { reason: "not-latest" } };
  const terminated = lastTerminatedAt(history);
  if (latest.createdByPrincipalId === null || (terminated !== null && !isBefore(terminated, latest.createdAt))) {
    return { kind: "rejected", rejection: { reason: "not-cancelable" } };
  }
  const deadline = cancelDeadline(latest);
  if (!isBefore(now, deadline)) return { kind: "rejected", rejection: { reason: "cancel-deadline-passed", deadline } };
  return { kind: "cancelable", pass: latest, deadline };
}

function view(history: AccountPassHistory, now: Temporal.Instant): OperatorAccountPassView {
  const check = cancelCheck(history, now);
  return {
    workspaceId: history.workspaceId,
    passes: history.passes.map((pass) => ({
      ...pass,
      cancelableUntil: check.kind === "cancelable" && check.pass.accountPassId === pass.accountPassId ? check.deadline : null,
    })),
    events: history.events,
    asOf: now,
  };
}

function rejected(rejection: AccountPassRejectionRecord): AccountPassCommandOutcome {
  return { kind: "rejected", rejection };
}

/** 계정 하나를 잠근 채 판단하고 쓴다. 저장했으면 쓰고 난 뒤의 이용권 판을 다시 읽어 답한다. */
type SingleWork = (locked: LockedAccountPasses, actor: AccountPassActor) => Promise<AccountPassRejectionRecord | null>;

export class AdministerAccountPasses {
  constructor(
    private readonly passes: AccountPassStore,
    private readonly clock: Clock,
  ) {}

  read(workspaceId: bigint): Effect.Effect<OperatorAccountPassView, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    const now = this.clock.now();
    return this.store(() => this.passes.read(workspaceId)).pipe(
      Effect.flatMap((history) => history === null ? Effect.fail(new AccountPassWorkspaceNotFound()) : Effect.succeed(view(history, now))),
    );
  }

  grant(input: GrantRequest): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) => {
      const live = liveEndsAt(locked.history, actor.at);
      if (live !== null) return { reason: "pass-active", endsAt: live };
      return this.insert(locked, actor, input, null);
    });
  }

  /**
   * 지금 끝 시각에서 잇고 살아 있는 자리 줄도 새 끝까지 늘린다. 끝난 계정이면 오늘부터 다시 주는 발급이 되고(기록도 발급으로 남는다),
   * 마지막으로 가졌던 자리를 다시 잡는다. 연장 요청은 자리를 고르지 않는다 — 자리는 이용권을 따라간다(seat-map §4.2).
   */
  extend(input: Omit<GrantRequest, "seats">): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) =>
      this.insert(locked, actor, { ...input, seats: undefined }, liveEndsAt(locked.history, actor.at)));
  }

  /**
   * 일괄 연장이다. 한 transaction이지만 계정마다 결과를 따로 낸다. 같은 요청 id로 이미 늘린 계정은 건너뛰고(재전송), 그사이 끝난 계정은 다시
   * 주지 않는다 — 끝난 고객에게 오늘부터 다시 주는 일은 고객 화면에서 사람이 보고 한다. 입금자는 계정마다 지난번 줄의 것을 잇는다.
   */
  bulkExtend(input: {
    readonly actorPrincipalId: bigint;
    readonly requestId: string;
    readonly workspaceIds: readonly bigint[];
    readonly months: number;
    readonly reason: AccountPassGrantReasonRecord;
    readonly memo: string | null;
  }): Effect.Effect<readonly BulkExtensionItem[], AccountPassUnavailable> {
    const workspaceIds = [...new Set(input.workspaceIds)];
    const actor = { principalId: input.actorPrincipalId, at: this.clock.now() };
    return this.store(() => this.passes.change(workspaceIds, async (lockedById) => {
      const items: BulkExtensionItem[] = [];
      for (const workspaceId of workspaceIds) {
        const locked = lockedById.get(workspaceId);
        if (locked === undefined) {
          items.push({ kind: "not-found", workspaceId });
          continue;
        }
        const done = locked.history.passes.find((pass) => pass.requestId === input.requestId);
        if (done !== undefined) {
          items.push({ kind: "already-extended", workspaceId, endsAt: done.endsAt });
          continue;
        }
        const live = liveEndsAt(locked.history, actor.at);
        if (live === null) {
          items.push({ kind: "rejected", workspaceId, rejection: { reason: "pass-ended" } });
          continue;
        }
        const period = nextPassPeriod({ now: actor.at, liveEndsAt: live, length: { kind: "months", months: input.months } });
        if (period.kind !== "period") {
          items.push({ kind: "rejected", workspaceId, rejection: { reason: period.kind } });
          continue;
        }
        // 계정마다 자리 충돌을 먼저 읽는다. 23P01은 transaction 전체를 깨므로 savepoint 없이 미리 걸러 그 계정만 빼고, 그사이 경합으로 난
        // 23P01은 묶음 전체 실패로 둔다(ADR 0116 결정 2).
        const seatChanges = extendedSeatEnds(locked.seats, actor.at, period.endsAt);
        const conflicts = await this.extensionConflicts(locked, seatChanges);
        if (conflicts.length > 0) {
          items.push({ kind: "rejected", workspaceId, rejection: { reason: "seat-taken", conflicts } });
          continue;
        }
        await locked.insert({
          kind: "extended",
          startsAt: period.startsAt,
          endsAt: period.endsAt,
          reason: input.reason,
          payerName: latestCounted(locked.history)?.payerName ?? null,
          memo: input.memo,
          requestId: input.requestId,
          actor,
        });
        await this.moveSeats(locked, seatChanges, "extended", input.reason, input.memo, actor);
        items.push({ kind: "extended", workspaceId, previousEndsAt: live, endsAt: period.endsAt });
      }
      return items;
    }));
  }

  cancel(input: { readonly actorPrincipalId: bigint; readonly workspaceId: bigint; readonly accountPassId: bigint }): Effect.Effect<
    AccountPassCommandOutcome,
    AccountPassUnavailable | AccountPassWorkspaceNotFound
  > {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) => {
      const check = cancelCheck(locked.history, actor.at);
      if (check.kind === "rejected") return check.rejection;
      // 운영자가 본 줄이 아니면 그사이 다른 운영자가 줄을 더한 것이다. 엉뚱한 줄을 무르지 않는다.
      if (check.pass.accountPassId !== input.accountPassId) return { reason: "not-latest" };
      await locked.cancel({ accountPassId: check.pass.accountPassId, actor });
      // 자리는 남는 이용권의 끝까지로 줄이기만 한다. 남는 줄이 없으면 시작 시각으로 비운다(ADR 0116 결정 1).
      const remaining = remainingEndAfterCancel(locked.history, check.pass.accountPassId);
      await this.moveSeats(locked, cutSeatEnds(locked.seats, actor.at, remaining), "corrected", "pass-canceled", null, actor);
      return null;
    });
  }

  /** 해지 시점 뒤의 모든 기간을 닫는다 — 뒤에 연장해 둔 줄도 함께 닫아야 나중에 저절로 되살아나지 않는다. */
  terminate(input: {
    readonly actorPrincipalId: bigint;
    readonly workspaceId: bigint;
    readonly confirmWorkspaceId: bigint;
    readonly point: AccountPassTerminationPoint;
    readonly reason: AccountPassTerminationReasonRecord;
    readonly memo: string | null;
  }): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    if (input.confirmWorkspaceId !== input.workspaceId) return Effect.succeed(rejected({ reason: "confirmation-mismatch" }));
    // "기타"는 무엇 때문인지 고정 목록이 말하지 못하므로 메모가 있어야 한다. 환불 판단의 1차 자료다.
    if (input.reason === "other" && input.memo === null) return Effect.succeed(rejected({ reason: "memo-required" }));
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) => {
      const cut = terminationCut({ now: actor.at, point: input.point });
      if (cut.kind !== "cut") return { reason: cut.kind };
      const live = liveEndsAt(locked.history, actor.at);
      if (live === null) return { reason: "no-active-pass" };
      if (!isBefore(cut.at, live)) return { reason: "termination-after-pass-end", endsAt: live };
      const changes = locked.history.passes
        .filter((pass) => counted(pass) && isBefore(cut.at, pass.endsAt))
        .map((pass) => ({ accountPassId: pass.accountPassId, previousEndsAt: pass.endsAt, nextEndsAt: terminatedEnd({ startsAt: pass.startsAt, cut: cut.at }) }));
      await locked.terminate({ changes, reason: input.reason, memo: input.memo, actor });
      await this.moveSeats(locked, cutSeatEnds(locked.seats, actor.at, cut.at), "revoked", input.reason, input.memo, actor);
      return null;
    });
  }

  /**
   * 이용권 줄 하나를 더하고 자리를 그 기간에 맞춘다. 살아 있는 계정이면 살아 있는 자리 줄을 새 끝까지 늘리고, 새로 주는 계정이면 고른 자리
   * (없으면 지난 자리)를 새 줄로 쓴다. 자리 충돌이 하나라도 있으면 이용권 줄도 쓰지 않는다(ADR 0116 결정 2).
   */
  private async insert(
    locked: LockedAccountPasses,
    actor: AccountPassActor,
    input: GrantRequest,
    live: Temporal.Instant | null,
  ): Promise<AccountPassRejectionRecord | null> {
    const period = nextPassPeriod({ now: actor.at, liveEndsAt: live, length: input.length });
    if (period.kind !== "period") return { reason: period.kind };
    let opening: readonly ResolvedSeat[] = [];
    const extending = live === null ? [] : extendedSeatEnds(locked.seats, actor.at, period.endsAt);
    if (live === null) {
      if (input.seats === undefined) {
        opening = lastHeldSeats(locked.history, locked.seats);
      } else {
        const resolution = await locked.resolveSeats(input.seats);
        if (resolution.kind === "region-not-eligibility-area") return { reason: resolution.kind, regionCodeValueId: resolution.regionCodeValueId };
        if (resolution.kind === "item-not-observed") return { reason: resolution.kind, item: resolution.item };
        opening = uniqueSeats(resolution.seats);
      }
      const conflicts = await locked.seatConflicts({ seats: opening, startsAt: period.startsAt, endsAt: period.endsAt, except: [] });
      if (conflicts.length > 0) return { reason: "seat-taken", conflicts };
    } else {
      const conflicts = await this.extensionConflicts(locked, extending);
      if (conflicts.length > 0) return { reason: "seat-taken", conflicts };
    }
    await locked.insert({
      kind: live === null ? "granted" : "extended",
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      reason: input.reason,
      payerName: input.payerName,
      memo: input.memo,
      requestId: null,
      actor,
    });
    if (opening.length > 0) {
      await locked.openSeats({ seats: opening, startsAt: period.startsAt, endsAt: period.endsAt, reason: input.reason, memo: input.memo, actor });
    }
    await this.moveSeats(locked, extending, "extended", input.reason, input.memo, actor);
    return null;
  }

  /** 늘릴 자리 줄마다 늘어나는 구간 `[지금 끝, 새 끝)`에 다른 줄이 있는지 미리 읽는다. */
  private async extensionConflicts(
    locked: LockedAccountPasses,
    changes: ReturnType<typeof extendedSeatEnds>,
  ): Promise<readonly SeatConflict[]> {
    const conflicts: SeatConflict[] = [];
    for (const change of changes) {
      const seat = locked.seats.find((candidate) => candidate.marketSeatId === change.marketSeatId)!;
      conflicts.push(...await locked.seatConflicts({
        seats: [seat],
        startsAt: change.previousEndsAt,
        endsAt: change.nextEndsAt,
        except: [seat.marketSeatId],
      }));
    }
    return conflicts;
  }

  private async moveSeats(
    locked: LockedAccountPasses,
    changes: Parameters<LockedAccountPasses["moveSeatEnds"]>[0]["changes"],
    kind: Parameters<LockedAccountPasses["moveSeatEnds"]>[0]["kind"],
    reason: Parameters<LockedAccountPasses["moveSeatEnds"]>[0]["reason"],
    memo: string | null,
    actor: AccountPassActor,
  ): Promise<void> {
    if (changes.length > 0) await locked.moveSeatEnds({ changes, kind, reason, memo, actor });
  }

  private single(
    actorPrincipalId: bigint,
    workspaceId: bigint,
    work: SingleWork,
  ): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    const actor = { principalId: actorPrincipalId, at: this.clock.now() };
    return this.store(async () => {
      try {
        return await this.passes.change([workspaceId], async (lockedById) => {
          const locked = lockedById.get(workspaceId);
          return locked === undefined ? undefined : await work(locked, actor);
        });
      } catch (error) {
        // 미리 읽은 뒤 다른 운영자가 같은 자리를 먼저 썼다. transaction은 이미 되돌려졌으니 바깥에서 지금 주인을 읽어 같은 거절로 답한다.
        if (!(error instanceof SeatTakenInRace)) throw error;
        const conflicts = await this.passes.seatConflicts(error.attempt);
        if (conflicts.length === 0) throw error;
        return { reason: "seat-taken", conflicts } satisfies AccountPassRejectionRecord;
      }
    }).pipe(
      Effect.flatMap((rejection) => {
        if (rejection === undefined) return Effect.fail(new AccountPassWorkspaceNotFound());
        if (rejection !== null) return Effect.succeed(rejected(rejection));
        return this.read(workspaceId).pipe(Effect.map((accountPass): AccountPassCommandOutcome => ({ kind: "saved", accountPass })));
      }),
    );
  }

  private store<A>(work: () => Promise<A>): Effect.Effect<A, AccountPassUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new AccountPassUnavailable(cause) });
  }
}
