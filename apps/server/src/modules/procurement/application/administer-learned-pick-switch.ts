/**
 * @module 책임: 운영자가 학습 맞춤 스위치를 읽고 켜고 끄는 use case와 그 결과 record를 소유한다(ADR 0076 결정 7).
 *
 * 셋을 한 모듈에 두는 이유는 같은 이유로 바뀌기 때문이다. "켜진 줄은 워크스페이스마다 하나", "켤 때와 읽을 때 등록 연결을 서버가 대조"
 * 규칙이 바뀌면 세 경로가 함께 바뀐다. 인가(운영자인가)는 controller의 guard가 진다.
 */
import { Effect } from "effect";
import type { Clock, Temporal } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickSwitchListRecord, LearnedPickSwitchStore } from "./learned-pick-switch-store";

/** 켜진 스위치 목록 상한이다. 공개 계약의 목록 상한과 같다. */
export const MAX_LEARNED_PICK_SWITCHES = 500;

/** 켜거나 끌 워크스페이스가 없다. 없는 대상은 거절 사유가 아니라 404다(시장 자리 명령과 같다). */
export class LearnedPickWorkspaceNotFound extends Error {
  constructor(readonly workspaceId: bigint) {
    super(`Workspace ${workspaceId} was not found`);
    this.name = "LearnedPickWorkspaceNotFound";
  }
}

export interface LearnedPickSwitchView extends LearnedPickSwitchListRecord {
  /** 지금 그 워크스페이스의 등록 사업자가 서버 대조로 이 업체에 이어지는가. */
  readonly linked: boolean;
}

export type LearnedPickSwitchRejection =
  | { readonly reason: "workspace-has-enabled-firm"; readonly enabledSupplierPartyId: bigint }
  | { readonly reason: "firm-not-linked" }
  | { readonly reason: "not-enabled" };

export type LearnedPickSwitchOutcome =
  | { readonly kind: "enabled"; readonly switch: LearnedPickSwitchView }
  | { readonly kind: "disabled"; readonly disabledAt: Temporal.Instant }
  | { readonly kind: "rejected"; readonly rejection: LearnedPickSwitchRejection };

type Failure = ProcurementDependencyUnavailable | LearnedPickWorkspaceNotFound;

export class AdministerLearnedPickSwitch {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly switches: LearnedPickSwitchStore,
    private readonly clock: Clock,
  ) {}

  list(): Effect.Effect<{ readonly switches: readonly LearnedPickSwitchView[]; readonly asOf: Temporal.Instant }, ProcurementDependencyUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(async (transaction) => {
        const enabled = await this.switches.listEnabled(transaction, MAX_LEARNED_PICK_SWITCHES);
        const switches = await Promise.all(enabled.map(async (entry) => ({
          ...entry,
          linked: await this.linked(transaction, entry.workspaceId, entry.supplierPartyId),
        })));
        return { switches, asOf };
      }),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  /**
   * 등록 연결 대조·켜진 줄 확인·쓰기를 한 transaction에서 한다. 같은 업체가 이미 켜져 있으면 다시 쓰지 않고 그 줄을 돌려준다 — 운영자가
   * 단추를 두 번 눌러도 이력이 늘지 않는다. 동시에 두 요청이 들어와도 부분 unique가 둘째 쓰기를 막는다.
   */
  enable(input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<LearnedPickSwitchOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const workspaceName = await this.switches.findWorkspaceName(transaction, input.workspaceId);
      if (workspaceName === null) throw new LearnedPickWorkspaceNotFound(input.workspaceId);
      const current = await this.switches.findEnabled(transaction, input.workspaceId);
      if (current !== null && current.supplierPartyId !== input.supplierPartyId) {
        return rejected({ reason: "workspace-has-enabled-firm", enabledSupplierPartyId: current.supplierPartyId });
      }
      if (!await this.linked(transaction, input.workspaceId, input.supplierPartyId)) return rejected({ reason: "firm-not-linked" });
      if (current === null) {
        await this.switches.enable(transaction, { ...input, at });
      }
      const view = (await this.switches.listEnabled(transaction, MAX_LEARNED_PICK_SWITCHES))
        .find((entry) => entry.workspaceId === input.workspaceId);
      // 같은 transaction에서 방금 쓰거나 확인한 줄이라 반드시 있다. 없으면 저장소 계약 위반이다.
      if (view === undefined) throw new Error("켠 학습 맞춤 스위치를 같은 transaction에서 다시 읽지 못했다");
      return { kind: "enabled", switch: { ...view, linked: true } };
    });
  }

  disable(input: { readonly workspaceId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<LearnedPickSwitchOutcome, Failure> {
    const at = this.clock.now();
    return this.run(async (transaction) => {
      const workspaceName = await this.switches.findWorkspaceName(transaction, input.workspaceId);
      if (workspaceName === null) throw new LearnedPickWorkspaceNotFound(input.workspaceId);
      const disabled = await this.switches.disable(transaction, { ...input, at });
      return disabled ? { kind: "disabled", disabledAt: at } : rejected({ reason: "not-enabled" });
    });
  }

  private run(work: (transaction: TransactionHandle) => Promise<LearnedPickSwitchOutcome>): Effect.Effect<LearnedPickSwitchOutcome, Failure> {
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(work),
      catch: (cause) => cause instanceof LearnedPickWorkspaceNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  /** 사업자번호 → 업체 대조는 등록 reader 한 곳만 한다(ADR 0076 결정 3). 원본에서 아직 이어지지 않은 등록은 연결이 아니다. */
  private async linked(transaction: TransactionHandle, workspaceId: bigint, supplierPartyId: bigint): Promise<boolean> {
    const businesses = await this.businesses.list(transaction, workspaceId);
    return businesses.some((business) =>
      business.supplier.kind === "linked" && business.supplier.supplierPartyId === supplierPartyId);
  }
}

function rejected(rejection: LearnedPickSwitchRejection): LearnedPickSwitchOutcome {
  return { kind: "rejected", rejection };
}
