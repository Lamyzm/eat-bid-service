/** @module 책임: 운영자 칸 수 use case 결과를 공개 V1 응답으로 옮긴다(ADR 0146 결정 3). */
import type { OperatorBusinessSlotsV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import type { BusinessSlotsView } from "../../application/administer-business-slots";

export function toOperatorBusinessSlotsResponse(view: BusinessSlotsView): OperatorBusinessSlotsV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    slots: view.slots,
    activeBusinessCount: view.activeBusinessCount,
    changes: view.changes.map((change) => ({
      slots: change.slots,
      previousSlots: change.previousSlots,
      changedAt: instantText(change.changedAt),
      actorPrincipalId: bigintText(change.actorPrincipalId),
    })),
    asOf: instantText(view.asOf),
  };
}
