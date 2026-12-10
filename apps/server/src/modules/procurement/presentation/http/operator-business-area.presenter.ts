/** @module 책임: 운영자 사업장 지역 use case 결과를 공개 V1 응답으로 옮긴다(#482). bigint id와 시각은 무손실 글자로 싣는다(ADR 0018). */
import type { OperatorBusinessAreasV1Response, OperatorUnsetBusinessesV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { BusinessAreasView, UnsetBusinessesView } from "../../application/administer-business-areas";

export function toOperatorBusinessAreasResponse(view: BusinessAreasView): OperatorBusinessAreasV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    businesses: view.businesses.map((business) => ({
      registeredBusinessId: bigintText(business.registeredBusinessId),
      source: business.source,
      eligibilityAreas: business.areas.map((area) => codeReferenceWire(area)),
    })),
    asOf: instantText(view.asOf),
  };
}

export function toOperatorUnsetBusinessesResponse(view: UnsetBusinessesView): OperatorUnsetBusinessesV1Response {
  return {
    items: view.items.map((item) => ({
      workspaceId: bigintText(item.workspaceId),
      registeredBusinessId: bigintText(item.registeredBusinessId),
      businessNumber: item.businessNumber,
      registeredAt: instantText(item.registeredAt),
      label: item.label,
      supplier: item.supplier,
    })),
    truncated: view.truncated,
    asOf: instantText(view.asOf),
  };
}
