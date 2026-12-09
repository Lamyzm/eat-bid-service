/**
 * @module 책임: 운영자가 계정의 학습 업체를 정하는 use case(`학습 업체로 정하기`)와 그 결과 record를 소유한다(ADR 0089 결정 4).
 *
 * 정할 수 있는 업체는 그 계정이 값을 받는 사업장의 업체 하나다 — 서버 대조로 이어진 등록이고, 같은 번호가 다른 계정에 있으면 이 계정이
 * 연결 계정이어야 한다. 대조와 쓰기를 한 transaction에서 하고, 동시에 둘이 정하면 부분 unique가 둘째 쓰기를 막는다. 인가는 controller의
 * OperatorGuard가 진다.
 */
import { Effect } from "effect";
import type { Clock } from "@eatbid/domain";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { AccountLearnedFirmReader } from "./account-learned-firm";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickDesignationRecord, LearnedPickDesignationStore } from "./learned-pick-designation-store";
import type { LearnedPickSwitchStore } from "./learned-pick-switch-store";

/** 정할 계정이 없다. 없는 대상은 거절 사유가 아니라 404다. */
export class LearnedFirmWorkspaceNotFound extends Error {
  constructor(readonly workspaceId: bigint) {
    super(`Workspace ${workspaceId} was not found`);
    this.name = "LearnedFirmWorkspaceNotFound";
  }
}

export type LearnedFirmDesignationRejection =
  // 이 계정의 등록 사업자 가운데 이 업체로 이어지는 것이 없다.
  | { readonly reason: "firm-not-registered" }
  // 이 계정에 등록은 있지만 그 번호의 값은 다른 계정이 받는다(연결 계정이 다르거나, 결정 전이고 다른 계정이 먼저 등록했다).
  | { readonly reason: "firm-held-elsewhere" };

export type LearnedFirmDesignationOutcome =
  | { readonly kind: "designated"; readonly designation: LearnedPickDesignationRecord }
  | { readonly kind: "rejected"; readonly rejection: LearnedFirmDesignationRejection };

type Failure = ProcurementDependencyUnavailable | LearnedFirmWorkspaceNotFound;

export class DesignateLearnedFirm {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly accounts: AccountLearnedFirmReader,
    private readonly designations: LearnedPickDesignationStore,
    private readonly workspaces: Pick<LearnedPickSwitchStore, "findWorkspaceName">,
    private readonly clock: Clock,
  ) {}

  /** 같은 업체가 이미 지금 지정이면 다시 쓰지 않고 그 줄을 돌려준다 — 단추를 두 번 눌러도 이력이 늘지 않는다. */
  designate(input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<LearnedFirmDesignationOutcome, Failure> {
    const at = this.clock.now();
    return Effect.tryPromise({
      try: () => this.unitOfWork.run(async (transaction): Promise<LearnedFirmDesignationOutcome> => {
        if (await this.workspaces.findWorkspaceName(transaction, input.workspaceId) === null) {
          throw new LearnedFirmWorkspaceNotFound(input.workspaceId);
        }
        const account = await this.accounts.read(transaction, input.workspaceId);
        const matching = account.businesses.filter((business) => business.supplierPartyId === input.supplierPartyId);
        if (matching.length === 0) return { kind: "rejected", rejection: { reason: "firm-not-registered" } };
        if (!matching.some((business) => business.holds)) return { kind: "rejected", rejection: { reason: "firm-held-elsewhere" } };
        if (account.designation?.supplierPartyId === input.supplierPartyId) return { kind: "designated", designation: account.designation };
        const designation = await this.designations.designate(transaction, { ...input, cause: "operator", at });
        return { kind: "designated", designation };
      }),
      catch: (cause) => cause instanceof LearnedFirmWorkspaceNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }
}
