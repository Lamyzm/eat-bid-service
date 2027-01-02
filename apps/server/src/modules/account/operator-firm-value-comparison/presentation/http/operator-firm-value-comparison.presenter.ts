/** @module 책임: 업체 값 비교 use case의 결과를 공개 V1 응답으로 옮긴다(ADR 0162). */
import type {
  OperatorFirmValueComparison,
  OperatorFirmValueComparisonListV1Response,
  OperatorFirmValueComparisonPublication,
  OperatorFirmValueComparisonV1Response,
} from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import type {
  ComparedFirm,
  ComparisonPublication,
  FirmValueComparison,
  FirmValueComparisonList,
} from "../../../shared/firm-value-comparison/application/firm-value-comparison-reader";

const publicationWire = (publication: ComparisonPublication): OperatorFirmValueComparisonPublication => ({
  fromMonth: publication.fromMonth,
  throughMonth: publication.throughMonth,
  computedAt: instantText(publication.computedAt),
});

const firmWire = ({ supplierPartyId, ...counts }: ComparedFirm): OperatorFirmValueComparison => ({
  supplierPartyId: bigintText(supplierPartyId),
  ...counts,
});

export function toFirmValueComparisonListResponse(list: FirmValueComparisonList): OperatorFirmValueComparisonListV1Response {
  return {
    publication: list.publication === null ? null : publicationWire(list.publication),
    firms: list.firms.map(firmWire),
  };
}

export function toFirmValueComparisonResponse(comparison: FirmValueComparison): OperatorFirmValueComparisonV1Response {
  switch (comparison.status) {
    case "not-published":
      return { status: comparison.status };
    case "no-comparable-notice":
      return { status: comparison.status, publication: publicationWire(comparison.publication) };
    case "compared":
      return {
        status: comparison.status,
        publication: publicationWire(comparison.publication),
        total: firmWire(comparison.total),
        months: comparison.months.map((month) => ({ ...month })),
      };
  }
}
