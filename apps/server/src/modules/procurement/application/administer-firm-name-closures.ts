/**
 * @module 책임: 운영자가 정정 요청을 받아 업체 이름을 닫거나 되돌리는 use case다. 계약 말을 기록 말로 옮기고, 없는 업체와 의존성 실패를
 * 나눈다(ADR 0099 결정 7, #681).
 */
import type { Clock } from "@eatbid/domain";

import type { FirmNameClosureStore } from "./firm-name-closure-store";
import { ProcurementDependencyUnavailable } from "./failures";
import { OperatorFirmNotFound } from "./operator-firms";

export type FirmNameClosureCommand =
  | { readonly state: "closed"; readonly verification: "business-registration-number"; readonly reason: string }
  | { readonly state: "reopened"; readonly reason: string };

export interface FirmNameClosureOutcome {
  readonly supplierPartyId: bigint;
  readonly closed: boolean;
  /** false면 이미 그 상태라 기록을 더하지 않았다. */
  readonly changed: boolean;
}

export class AdministerFirmNameClosures {
  constructor(private readonly store: FirmNameClosureStore, private readonly clock: Clock) {}

  /** 처리한 운영자는 guard가 해소한 principal이다 — 요청 본문으로 받지 않는다. */
  async set(actorPrincipalId: bigint, supplierPartyId: bigint, command: FirmNameClosureCommand): Promise<FirmNameClosureOutcome> {
    const occurredAt = this.clock.now();
    let result;
    try {
      result = await this.store.record(command.state === "closed"
        ? {
          kind: "closed",
          supplierPartyId,
          verification: "business_registration_number",
          reason: command.reason,
          actorPrincipalId,
          occurredAt,
        }
        : { kind: "reopened", supplierPartyId, reason: command.reason, actorPrincipalId, occurredAt });
    } catch (error) {
      throw new ProcurementDependencyUnavailable(error);
    }
    if (result.kind === "firm-not-found") throw new OperatorFirmNotFound(supplierPartyId);
    return { supplierPartyId, closed: command.state === "closed", changed: result.kind === "recorded" };
  }
}
