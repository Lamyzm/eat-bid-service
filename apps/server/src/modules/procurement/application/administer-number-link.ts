/**
 * @module 책임: 같은 사업자번호의 연결 계정을 미리 보고·정하고·바꾸고·무르는 운영자 use case와 결과 record를 소유한다(ADR 0089 결정 3·4).
 *
 * 넷을 한 모듈에 두는 이유: "다른 계정에 생길 일"을 미리 보기와 쓰기가 같은 계산으로 내야 단추 위 글과 실제 결과가 같다. 쓰기는
 * 번호 단위 잠금 아래에서 결정 줄과, 그 결정으로 지정 업체를 잃은 계정의 학습 지정 닫기를 한 transaction으로 한다. 인가는 controller의
 * OperatorGuard가 진다.
 */
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { numberHolder, numberLinkCancelDeadline } from "../domain/number-holding";
import type { AccountLearnedFirmReader, AssumedNumberLink } from "./account-learned-firm";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickDesignationStore } from "./learned-pick-designation-store";
import type {
  FirmDescriber,
  FirmDescription,
  NumberLinkDecisionRecord,
  NumberLinkStore,
  NumberRegistrationRecord,
} from "./number-link-store";

/** 대상 등록이나 결정이 없다. 없는 대상은 거절 사유가 아니라 404다. */
export class NumberLinkTargetNotFound extends Error {
  constructor(readonly target: "registered-business" | "number-link", readonly id: bigint) {
    super(`${target} ${id} was not found`);
    this.name = "NumberLinkTargetNotFound";
  }
}

/** 번호를 가진 계정 하나에 생기는 일이다. */
export interface NumberLinkEffect {
  readonly workspaceId: bigint;
  readonly workspaceName: string;
  readonly registeredBusinessId: bigint;
  /** 이 번호의 업체다. 서버 대조로 이어지지 않았으면 null이다. */
  readonly firm: FirmDescription | null;
  readonly holdsBefore: boolean;
  readonly holdsAfter: boolean;
  readonly learnedFirmBefore: FirmDescription | null;
  readonly learnedFirmAfter: FirmDescription | null;
}

export interface NumberLinkSituation {
  readonly businessNumber: string;
  readonly currentDecision: NumberLinkDecisionRecord | null;
  /** 이 번호를 등록한 계정마다 한 줄이다. 등록 순서대로다. */
  readonly effects: readonly NumberLinkEffect[];
}

export type NumberLinkRejection =
  // 이 번호를 등록한 계정이 하나뿐이다. 정할 연결 계정이 없다.
  | { readonly reason: "number-not-shared" }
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

interface AccountState {
  readonly registration: NumberRegistrationRecord;
  readonly firmId: bigint | null;
  readonly holds: boolean;
  readonly learned: bigint | null;
}

export class AdministerNumberLink {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly links: NumberLinkStore,
    private readonly designations: LearnedPickDesignationStore,
    private readonly accounts: AccountLearnedFirmReader,
    private readonly firms: FirmDescriber,
    private readonly clock: Clock,
  ) {}

  /** 이 등록의 계정을 연결 계정으로 정하면 번호를 가진 계정마다 무엇이 바뀌는지다. 아무것도 쓰지 않는다. */
  preview(registeredBusinessId: bigint): Effect.Effect<NumberLinkSituation, Failure> {
    return this.run(async (transaction) => {
      const registration = await this.registration(transaction, registeredBusinessId);
      const { businessNumber } = registration;
      const [registrations, current] = await Promise.all([
        this.links.listRegistrations(transaction, businessNumber),
        this.links.findCurrentDecision(transaction, businessNumber),
      ]);
      const before = await this.view(transaction, registrations, current?.workspaceId ?? null);
      const after = await this.view(transaction, registrations, registration.workspaceId);
      return this.situation(transaction, before, after, businessNumber, current);
    });
  }

  /** 결정이 없는 번호의 연결 계정을 이 등록의 계정으로 정한다(`고객 N에 연결`). */
  link(input: { readonly registeredBusinessId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<NumberLinkOutcome, Failure> {
    return this.decide({ ...input, cause: "link" });
  }

  /** 정해진 연결 계정을 이 등록의 계정으로 옮긴다(`연결 바꾸기`). 새 결정 줄이 남는다. */
  relink(input: { readonly registeredBusinessId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<NumberLinkOutcome, Failure> {
    return this.decide({ ...input, cause: "relink" });
  }

  /**
   * 번호의 가장 나중 결정을 무른다. 그 결정이 닫은 학습 지정은, 그 계정에 그 뒤 다른 지정이 없으면 되살린다 — 정하기를 무르면 정하기
   * 전과 같은 값 모양으로 돌아가야 한다. 되살린 지정도 새 줄이다(`link-cancelled`).
   */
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

      const registrations = await this.links.listRegistrations(transaction, latest.businessNumber);
      const before = await this.view(transaction, registrations, latest.workspaceId);
      await this.links.cancelDecision(transaction, { ...input, at });
      for (const ended of await this.designations.listEndedByLink(transaction, latest.businessNumberLinkId)) {
        if (await this.designations.findCurrent(transaction, ended.workspaceId) !== null) continue;
        await this.designations.designate(transaction, {
          workspaceId: ended.workspaceId,
          supplierPartyId: ended.supplierPartyId,
          cause: "link-cancelled",
          actorPrincipalId: input.actorPrincipalId,
          at,
        });
      }
      const live = await this.links.findCurrentDecision(transaction, latest.businessNumber);
      const after = await this.view(transaction, registrations, live?.workspaceId ?? null);
      const decision = { ...latest, cancelledAt: at };
      return { kind: "cancelled", decision, situation: await this.situation(transaction, before, after, latest.businessNumber, live) };
    });
  }

  private decide(input: {
    readonly registeredBusinessId: bigint;
    readonly actorPrincipalId: bigint;
    readonly cause: "link" | "relink";
  }): Effect.Effect<NumberLinkOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const registration = await this.registration(transaction, input.registeredBusinessId);
      const { businessNumber, workspaceId } = registration;
      await this.links.lockNumber(transaction, businessNumber);
      const registrations = await this.links.listRegistrations(transaction, businessNumber);
      if (new Set(registrations.map((entry) => entry.workspaceId)).size < 2) return rejected({ reason: "number-not-shared" });
      const current = await this.links.findCurrentDecision(transaction, businessNumber);
      if (input.cause === "link" && current !== null) {
        return rejected({ reason: "already-decided", decidedWorkspaceId: current.workspaceId });
      }
      if (input.cause === "relink") {
        if (current === null) return rejected({ reason: "not-decided" });
        if (current.workspaceId === workspaceId) return rejected({ reason: "already-linked-here" });
      }

      const before = await this.view(transaction, registrations, current?.workspaceId ?? null);
      const after = await this.view(transaction, registrations, workspaceId);
      const decision = await this.links.insertDecision(transaction, {
        businessNumber,
        workspaceId,
        cause: input.cause,
        actorPrincipalId: input.actorPrincipalId,
        at,
      });
      // 지정 업체를 잃은 계정은 지정을 닫는다. 그러면 값을 받는 남은 첫 사업장이 학습 업체가 된다(ADR 0089 결정 4).
      for (const state of after) {
        if (state.holds || state.firmId === null) continue;
        const designation = await this.designations.findCurrent(transaction, state.registration.workspaceId);
        if (designation?.supplierPartyId !== state.firmId) continue;
        await this.designations.endByLink(transaction, {
          workspaceId: state.registration.workspaceId,
          businessNumberLinkId: decision.businessNumberLinkId,
          actorPrincipalId: input.actorPrincipalId,
          at,
        });
      }
      return { kind: "linked", decision, situation: await this.situation(transaction, before, after, businessNumber, decision) };
    });
  }

  private async registration(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<NumberRegistrationRecord> {
    const registration = await this.links.findRegistration(transaction, registeredBusinessId);
    if (registration === null) throw new NumberLinkTargetNotFound("registered-business", registeredBusinessId);
    return registration;
  }

  /**
   * 번호의 연결 계정이 `decidedWorkspaceId`일 때 이 번호를 등록한 계정마다의 상태다. 결정을 가정으로 끼워 계산하므로 쓰기 전에 부르면
   * 미리 보기이고, 쓰기 뒤에 부르면 실제 결과다. 지정 업체를 잃은 지정은 닫혔든 안 닫혔든 학습 업체 계산에서 같은 답을 낸다.
   */
  private async view(
    transaction: TransactionHandle,
    registrations: readonly NumberRegistrationRecord[],
    decidedWorkspaceId: bigint | null,
  ): Promise<readonly AccountState[]> {
    const businessNumber = registrations[0]?.businessNumber;
    if (businessNumber === undefined) return [];
    const assumed: AssumedNumberLink = { businessNumber, decidedWorkspaceId };
    const holder = numberHolder(registrations, decidedWorkspaceId);
    const workspaces = [...new Map(registrations.map((entry) => [entry.workspaceId, entry])).values()];
    const states: AccountState[] = [];
    for (const registration of workspaces) {
      const account = await this.accounts.read(transaction, registration.workspaceId, assumed);
      const business = account.businesses.find((entry) => entry.registeredBusinessId === registration.registeredBusinessId);
      states.push({
        registration,
        firmId: business?.supplierPartyId ?? null,
        holds: holder === registration.workspaceId,
        learned: account.learnedFirm?.supplierPartyId ?? null,
      });
    }
    return states;
  }

  private async situation(
    transaction: TransactionHandle,
    before: readonly AccountState[],
    after: readonly AccountState[],
    businessNumber: string,
    currentDecision: NumberLinkDecisionRecord | null,
  ): Promise<NumberLinkSituation> {
    const afterOf = new Map(after.map((state) => [state.registration.workspaceId, state]));
    const ids = [...before, ...after].flatMap((state) => [state.firmId, state.learned]).filter((id): id is bigint => id !== null);
    const described = await this.firms.describe(transaction, [...new Set(ids)]);
    const firm = (id: bigint | null): FirmDescription | null =>
      id === null ? null : described.get(id) ?? { supplierPartyId: id, supplierLabel: null, businessNumber: null };
    return {
      businessNumber,
      currentDecision,
      effects: before.map((state) => {
        const next = afterOf.get(state.registration.workspaceId) ?? state;
        return {
          workspaceId: state.registration.workspaceId,
          workspaceName: state.registration.workspaceName,
          registeredBusinessId: state.registration.registeredBusinessId,
          firm: firm(state.firmId),
          holdsBefore: state.holds,
          holdsAfter: next.holds,
          learnedFirmBefore: firm(state.learned),
          learnedFirmAfter: firm(next.learned),
        };
      }),
    };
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
