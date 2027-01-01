/** @module 책임: 학습 업체를 정한 결과를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type { LearnedFirmDesignation, LearnedFirmDesignationResult } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import type { LearnedFirmDesignationOutcome } from "../../../application/designate-learned-firm";
import type { LearnedPickDesignationRecord } from "../../../application/learned-pick-designation-store";

function designationWire(record: LearnedPickDesignationRecord): LearnedFirmDesignation {
  return {
    learnedPickDesignationId: bigintText(record.learnedPickDesignationId),
    workspaceId: bigintText(record.workspaceId),
    supplierPartyId: bigintText(record.supplierPartyId),
    designatedAt: instantText(record.designatedAt),
    designatedByPrincipalId: bigintText(record.designatedByPrincipalId),
    cause: record.cause,
  };
}

export function toLearnedFirmDesignationResult(outcome: LearnedFirmDesignationOutcome): LearnedFirmDesignationResult {
  return outcome.kind === "designated"
    ? { kind: "designated", designation: designationWire(outcome.designation) }
    : { kind: "rejected", rejection: { reason: outcome.rejection.reason } };
}
