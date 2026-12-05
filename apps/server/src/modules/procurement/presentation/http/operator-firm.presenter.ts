/** @module 책임: 운영자 업체 검색·최근 본 업체 application record를 공개 V1 응답으로 직렬화하는 순수 presenter다(#251). */
import type {
  OperatorFirmSearchV1Response,
  OperatorRecentFirmsV1Response,
  SupplierFirm,
} from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { OperatorFirmCandidateRecord, OperatorFirmRecord } from "../../application/operator-firm-reader";
import type { OperatorRecentFirmRecord } from "../../application/operator-recent-firm-store";

export function supplierFirmWire(firm: OperatorFirmRecord): SupplierFirm {
  return {
    supplierPartyId: bigintText(firm.supplierPartyId),
    supplierLabel: firm.supplierLabel,
    businessNumber: firm.businessNumber,
  };
}

export function toOperatorFirmSearchResponse(firms: readonly OperatorFirmCandidateRecord[]): OperatorFirmSearchV1Response {
  return {
    firms: firms.map((firm) => ({
      ...supplierFirmWire(firm),
      lastOpenedAt: firm.lastOpenedAt === null ? null : instantText(firm.lastOpenedAt),
      latestEligibilityAreas: firm.latestAreas === null ? null : firm.latestAreas.map((area) => codeReferenceWire(area)),
    })),
  };
}

export function toOperatorRecentFirmsResponse(firms: readonly OperatorRecentFirmRecord[]): OperatorRecentFirmsV1Response {
  return { firms: firms.map((firm) => ({ ...supplierFirmWire(firm), viewedAt: instantText(firm.viewedAt) })) };
}
