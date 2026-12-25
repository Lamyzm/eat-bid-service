/** @module 책임: 지역별 받을 수 use case 결과를 공개 V1 응답으로 옮긴다(ADR 0146 결정 6). */
import type { OperatorAreaCapacitiesV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../../platform/http/wire";
import type { AreaCapacitiesView } from "../../application/administer-area-capacities";

export function toOperatorAreaCapacitiesResponse(view: AreaCapacitiesView): OperatorAreaCapacitiesV1Response {
  return {
    defaultCapacity: view.defaultCapacity,
    items: view.items.map((item) => ({ eligibilityArea: codeReferenceWire(item.area), capacity: item.capacity })),
    changes: view.changes.map((change) => ({
      eligibilityArea: codeReferenceWire(change.area),
      capacity: change.capacity,
      previousCapacity: change.previousCapacity,
      changedAt: instantText(change.changedAt),
      actorPrincipalId: bigintText(change.actorPrincipalId),
    })),
    asOf: instantText(view.asOf),
  };
}
