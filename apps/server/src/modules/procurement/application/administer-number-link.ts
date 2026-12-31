/**
 * @module 책임: 사업자번호가 어느 계정의 묶음에 드는지를 운영자가 미리 보고·정하고·바꾸고·무르는 use case와 결과 record를 소유한다(ADR 0089 결정 3, ADR 0148 결정 4).
 *
 * 넷을 한 모듈에 두는 이유: "계정마다 생길 일"을 미리 보기와 쓰기가 같은 계산으로 내야 단추 위 글과 실제 결과가 같다. 묶음은 값 나누기와 같은
 * 규칙(`groupWorkspaceOf`)으로 정한다. 연결은 묶음만 옮긴다. 등록도 학습 지정도 건드리지 않아 계정이 받는 값의 업체는 그대로다. 쓰기는 번호 단위
 * 잠금 아래 한 transaction으로 한다. 인가는 controller의 OperatorGuard가 진다.
 */
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { numberLinkCancelDeadline } from "../domain/number-holding";
import type { NumberGroupReader } from "../shared/value-split/application/number-group-reader";
import { groupWorkspaceOf, type NumberGroupFacts } from "../shared/value-split/domain/number-group";
import { ProcurementDependencyUnavailable } from "./failures";
import type { FirmDescription, NumberLinkCause, NumberLinkDecisionRecord, NumberLinkStore } from "./number-link-store";

/** 대상 등록이나 계정이나 결정이 없다. 없는 대상은 거절 사유가 아니라 404다. */
export class NumberLinkTargetNotFound extends Error {
  constructor(readonly target: "registered-business" | "workspace" | "number-link", readonly id: bigint) {
    super(`${target} ${id} was not found`);
    this.name = "NumberLinkTargetNotFound";
  }
}

/** 계정 하나에 생기는 일이다. */
export interface NumberLinkEffect {
  readonly workspaceId: bigint;
  readonly workspaceName: string;
  /** 이 계정이 이 번호를 지금 등록해 둔 등록이다. 등록하지 않은 계정이면 null이다. */
  readonly registeredBusinessId: bigint | null;
  /** 이 번호의 업체다. 서버 대조로 이어지지 않았으면 null이다. */
  readonly firm: FirmDescription | null;
  /** 이 번호가 이 계정의 묶음에 드는가. */
  readonly holdsBefore: boolean;
  readonly holdsAfter: boolean;
}

export interface NumberLinkSituation {
  readonly businessNumber: string;
  readonly currentDecision: NumberLinkDecisionRecord | null;
  /** 이 번호를 등록한 계정이 등록 순서대로 오고, 등록하지 않았지만 앞이나 뒤의 묶음인 계정이 그다음이다. */
  readonly effects: readonly NumberLinkEffect[];
}

export type NumberLinkRejection =
  // 이미 연결 계정이 정해져 있다. 옮기려면 `연결 바꾸기`다.
  | { readonly reason: "already-decided"; readonly decidedWorkspaceId: bigint }
  // 아직 연결 계정이 없다. 바꾸기 전에 정하기다.
  | { readonly reason: "not-decided" }
  // 지금 연결 계정이 이미 이 계정이다.
  | { readonly reason: "already-linked-here" }
  // 이 번호의 가장 나중 결정이 아니다. 취소는 가장 나중 줄만이다.
  | { readonly reason: "not-latest" }
  | { readonly reason: "already-cancelled" }
  // 오늘 정한 결정만 오늘 안에 무른다. 그 뒤로는 `연결 바꾸기`다.
  | { readonly reason: "past-deadline"; readonly deadline: Temporal.Instant };

export type NumberLinkOutcome =
  | { readonly kind: "linked"; readonly decision: NumberLinkDecisionRecord; readonly situation: NumberLinkSituation }
  | { readonly kind: "cancelled"; readonly decision: NumberLinkDecisionRecord; readonly situation: NumberLinkSituation }
  | { readonly kind: "rejected"; readonly rejection: NumberLinkRejection };

type Failure = ProcurementDependencyUnavailable | NumberLinkTargetNotFound;

/** 번호를 어느 계정의 묶음으로 옮길지다. 번호는 그 번호를 가진 등록의 번호로 가리킨다. 계정이 그 번호를 등록해 두지 않아도 된다. */
interface NumberLinkTarget {
  readonly registeredBusinessId: bigint;
  readonly workspaceId: bigint;
}

export class AdministerNumberLink {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly links: NumberLinkStore,
    private readonly groups: NumberGroupReader,
    private readonly clock: Clock,
  ) {}

  /** 번호를 이 계정의 묶음으로 정하면 계정마다 무엇이 바뀌는지다. 아무것도 쓰지 않는다. */
  preview(target: NumberLinkTarget): Effect.Effect<NumberLinkSituation, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const businessNumber = await this.numberOf(transaction, target.registeredBusinessId);
      await this.requireWorkspace(transaction, target.workspaceId);
      const facts = await this.factsOf(transaction, businessNumber, at);
      const currentDecision = await this.links.findCurrentDecision(transaction, businessNumber);
      const effects = await this.effects(transaction, businessNumber, facts, target.workspaceId);
      return { businessNumber, currentDecision, effects };
    });
  }

  /** 결정이 없는 번호를 이 계정의 묶음으로 정한다(`고객 N에 연결`). */
  link(input: NumberLinkTarget & { readonly actorPrincipalId: bigint }): Effect.Effect<NumberLinkOutcome, Failure> {
    return this.decide({ ...input, cause: "link" });
  }

  /** 정해진 번호를 이 계정의 묶음으로 옮긴다(`연결 바꾸기`). 새 결정 줄이 남는다. */
  relink(input: NumberLinkTarget & { readonly actorPrincipalId: bigint }): Effect.Effect<NumberLinkOutcome, Failure> {
    return this.decide({ ...input, cause: "relink" });
  }

  /** 번호의 가장 나중 결정을 무른다. 그 앞 결정이 있으면 그 결정이, 없으면 기본 규칙이 다시 묶음을 정한다. */
  cancel(input: { readonly businessNumberLinkId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<NumberLinkOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const target = await this.links.findDecision(transaction, input.businessNumberLinkId);
      if (target === null) throw new NumberLinkTargetNotFound("number-link", input.businessNumberLinkId);
      await this.links.lockNumber(transaction, target.businessNumber);
      const latest = await this.links.findLatestDecision(transaction, target.businessNumber);
      if (latest?.businessNumberLinkId !== target.businessNumberLinkId) return rejected({ reason: "not-latest" });
      if (latest.cancelledAt !== null) return rejected({ reason: "already-cancelled" });
      const deadline = numberLinkCancelDeadline(latest.decidedAt);
      if (Temporal.Instant.compare(at, deadline) >= 0) return rejected({ reason: "past-deadline", deadline });

      const facts = await this.factsOf(transaction, latest.businessNumber, at);
      await this.links.cancelDecision(transaction, { ...input, at });
      const live = await this.links.findCurrentDecision(transaction, latest.businessNumber);
      const effects = await this.effects(transaction, latest.businessNumber, facts, live?.workspaceId ?? null);
      return {
        kind: "cancelled",
        decision: { ...latest, cancelledAt: at },
        situation: { businessNumber: latest.businessNumber, currentDecision: live, effects },
      };
    });
  }

  private decide(input: NumberLinkTarget & {
    readonly actorPrincipalId: bigint;
    readonly cause: NumberLinkCause;
  }): Effect.Effect<NumberLinkOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const businessNumber = await this.numberOf(transaction, input.registeredBusinessId);
      await this.requireWorkspace(transaction, input.workspaceId);
      await this.links.lockNumber(transaction, businessNumber);
      const facts = await this.factsOf(transaction, businessNumber, at);
      const decided = facts.decidedWorkspaceId;
      if (input.cause === "link" && decided !== null) return rejected({ reason: "already-decided", decidedWorkspaceId: decided });
      if (input.cause === "relink") {
        if (decided === null) return rejected({ reason: "not-decided" });
        if (decided === input.workspaceId) return rejected({ reason: "already-linked-here" });
      }

      const effects = await this.effects(transaction, businessNumber, facts, input.workspaceId);
      const decision = await this.links.insertDecision(transaction, {
        businessNumber,
        workspaceId: input.workspaceId,
        cause: input.cause,
        actorPrincipalId: input.actorPrincipalId,
        at,
      });
      return { kind: "linked", decision, situation: { businessNumber, currentDecision: decision, effects } };
    });
  }

  private async numberOf(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<string> {
    const businessNumber = await this.links.findRegisteredNumber(transaction, registeredBusinessId);
    if (businessNumber === null) throw new NumberLinkTargetNotFound("registered-business", registeredBusinessId);
    return businessNumber;
  }

  private async requireWorkspace(transaction: TransactionHandle, workspaceId: bigint): Promise<void> {
    const names = await this.links.workspaceNames(transaction, [workspaceId]);
    if (!names.has(workspaceId)) throw new NumberLinkTargetNotFound("workspace", workspaceId);
  }

  private async factsOf(transaction: TransactionHandle, businessNumber: string, at: Temporal.Instant): Promise<NumberGroupFacts> {
    const facts = (await this.groups.readFacts(transaction, { businessNumbers: [businessNumber], at })).get(businessNumber);
    // 물은 번호의 사실이 빠졌는데 결정이 없다고 보면 이미 정한 번호에 결정이 하나 더 생긴다.
    if (facts === undefined) throw new Error("번호의 묶음 사실을 읽지 못했다");
    return facts;
  }

  /**
   * 지금 사실에서 운영자 결정만 `decidedWorkspaceId`로 바꿨을 때 계정마다의 앞뒤다. 결정을 가정으로 끼워 계산하므로 쓰기 전에 불러도 쓴 뒤의 결과와
   * 같다. 계정의 차례는 묶음 규칙과 같은 처음 등록한 순서다.
   */
  private async effects(
    transaction: TransactionHandle,
    businessNumber: string,
    facts: NumberGroupFacts,
    decidedWorkspaceId: bigint | null,
  ): Promise<readonly NumberLinkEffect[]> {
    const before = groupWorkspaceOf(facts);
    const after = groupWorkspaceOf({ ...facts, decidedWorkspaceId });
    const registered = new Map(facts.registrations.filter((entry) => entry.active).map((entry) => [entry.workspaceId, entry.registeredBusinessId]));
    const inRegistrationOrder = facts.registrations.map((entry) => entry.workspaceId).filter((id) => registered.has(id));
    const workspaceIds = [...new Set([...inRegistrationOrder, before, after])].filter((id): id is bigint => id !== null);
    const [names, firm] = await Promise.all([
      this.links.workspaceNames(transaction, workspaceIds),
      this.links.findFirm(transaction, businessNumber),
    ]);
    return workspaceIds.map((workspaceId) => {
      const workspaceName = names.get(workspaceId);
      if (workspaceName === undefined) throw new Error("등록이나 결정이 가리키는 계정이 없다");
      return {
        workspaceId,
        workspaceName,
        registeredBusinessId: registered.get(workspaceId) ?? null,
        firm,
        holdsBefore: before === workspaceId,
        holdsAfter: after === workspaceId,
      };
    });
  }

  private run<Value>(work: (transaction: TransactionHandle) => Promise<Value>): Effect.Effect<Value, Failure> {
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(work),
      catch: (cause) => cause instanceof NumberLinkTargetNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }
}

function rejected(rejection: NumberLinkRejection): NumberLinkOutcome {
  return { kind: "rejected", rejection };
}
