/**
 * @module 책임: 운영자가 계정 이용권을 조회·발급·연장·일괄 연장·취소·해지하는 use case와 그 상태 전이 규칙을 소유한다(ADR 0089 결정 2).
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
  AccountPassUnavailable,
  AccountPassWorkspaceNotFound,
  type AccountPassActor,
  type AccountPassEventRecord,
  type AccountPassGrantReasonRecord,
  type AccountPassHistory,
  type AccountPassStore,
  type AccountPassTerminationReasonRecord,
  type LockedAccountPasses,
  type NumberLinkWait,
  type StoredAccountPass,
} from "./account-pass-store";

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
  | { readonly reason: "number-link-pending" };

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
}

function isBefore(left: Temporal.Instant, right: Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

/** 판정에 드는 줄이다. 취소한 줄과 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다. 운영 고객 목록도 같은 정의로 상태를 센다. */
export function counted(pass: StoredAccountPass): boolean {
  return pass.canceledAt === null && isBefore(pass.startsAt, pass.endsAt);
}

/** 지금 이용 중이거나 앞으로 이어질 기간의 마지막 끝이다. 없으면 이용권이 끝났거나 받은 적이 없다. */
function liveEndsAt(history: AccountPassHistory, now: Temporal.Instant): Temporal.Instant | null {
  let last: Temporal.Instant | null = null;
  for (const pass of history.passes) {
    if (!counted(pass) || !isBefore(now, pass.endsAt)) continue;
    if (last === null || isBefore(last, pass.endsAt)) last = pass.endsAt;
  }
  return last;
}

function latestCounted(history: AccountPassHistory): StoredAccountPass | null {
  let latest: StoredAccountPass | null = null;
  for (const pass of history.passes) {
    if (pass.canceledAt !== null) continue;
    if (latest === null || latest.accountPassId < pass.accountPassId) latest = pass;
  }
  return latest;
}

function lastTerminatedAt(history: AccountPassHistory): Temporal.Instant | null {
  let last: Temporal.Instant | null = null;
  for (const event of history.events) {
    if (event.kind !== "terminated") continue;
    if (last === null || isBefore(last, event.occurredAt)) last = event.occurredAt;
  }
  return last;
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
    private readonly links: NumberLinkWait,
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
      if (await this.awaitsLink(input.workspaceId)) return { reason: "number-link-pending" };
      const live = liveEndsAt(locked.history, actor.at);
      if (live !== null) return { reason: "pass-active", endsAt: live };
      return this.insert(locked, actor, input, null, null);
    });
  }

  /** 지금 끝 시각에서 잇는다. 끝난 계정이면 오늘부터 다시 주는 발급이 된다(기록도 발급으로 남는다). */
  extend(input: GrantRequest): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    return this.single(input.actorPrincipalId, input.workspaceId, async (locked, actor) =>
      await this.awaitsLink(input.workspaceId)
        ? { reason: "number-link-pending" }
        : this.insert(locked, actor, input, liveEndsAt(locked.history, actor.at), null));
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
      // 잠근(있는) 계정만 묻는다. 없는 계정은 아래에서 not-found로 답한다.
      const present = [...lockedById.keys()];
      const awaiting = present.length === 0 ? new Set<bigint>() : await this.links.awaitingWorkspaces(present);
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
        if (awaiting.has(workspaceId)) {
          items.push({ kind: "rejected", workspaceId, rejection: { reason: "number-link-pending" } });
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
      return null;
    });
  }

  private async insert(
    locked: LockedAccountPasses,
    actor: AccountPassActor,
    input: GrantRequest,
    live: Temporal.Instant | null,
    requestId: string | null,
  ): Promise<AccountPassRejectionRecord | null> {
    const period = nextPassPeriod({ now: actor.at, liveEndsAt: live, length: input.length });
    if (period.kind !== "period") return { reason: period.kind };
    await locked.insert({
      kind: live === null ? "granted" : "extended",
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      reason: input.reason,
      payerName: input.payerName,
      memo: input.memo,
      requestId,
      actor,
    });
    return null;
  }

  private single(
    actorPrincipalId: bigint,
    workspaceId: bigint,
    work: SingleWork,
  ): Effect.Effect<AccountPassCommandOutcome, AccountPassUnavailable | AccountPassWorkspaceNotFound> {
    const actor = { principalId: actorPrincipalId, at: this.clock.now() };
    return this.store(() => this.passes.change([workspaceId], async (lockedById) => {
      const locked = lockedById.get(workspaceId);
      return locked === undefined ? undefined : await work(locked, actor);
    })).pipe(
      Effect.flatMap((rejection) => {
        if (rejection === undefined) return Effect.fail(new AccountPassWorkspaceNotFound());
        if (rejection !== null) return Effect.succeed(rejected(rejection));
        return this.read(workspaceId).pipe(Effect.map((accountPass): AccountPassCommandOutcome => ({ kind: "saved", accountPass })));
      }),
    );
  }

  /**
   * 계정 잠금 안에서 묻지만 번호 연결은 다른 읽기라 같은 transaction이 아니다. 그사이 연결 계정이 정해지면 한 번 거절되거나 한 번
   * 더 받아들여질 수 있다 — 둘 다 운영자가 판을 다시 보면 드러나는 일이고 값 판정은 매 요청 번호 연결을 다시 읽는다.
   */
  private async awaitsLink(workspaceId: bigint): Promise<boolean> {
    return (await this.links.awaitingWorkspaces([workspaceId])).has(workspaceId);
  }

  private store<A>(work: () => Promise<A>): Effect.Effect<A, AccountPassUnavailable> {
    return Effect.tryPromise({ try: work, catch: (cause) => new AccountPassUnavailable(cause) });
  }
}
