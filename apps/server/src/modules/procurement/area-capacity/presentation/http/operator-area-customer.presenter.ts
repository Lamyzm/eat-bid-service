/** @module 책임: 지역별 고객 사업장 use case 결과를 공개 V1 응답 둘로 옮긴다(#1435, ADR 0146 결정 7). */
import type {
  OperatorAreaCustomerBusiness,
  OperatorAreaCustomerMeta,
  OperatorAreaCustomersV1Response,
  OperatorCustomerAreaCountsV1Response,
} from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import {
  AREA_CUSTOMERS_CALCULATION_VERSION,
  type AreaCustomersBasis,
  type AreaCustomersView,
  type CustomerAreaCountsView,
  type NamedBusiness,
} from "../../application/count-area-customers";

function metaWire(basis: AreaCustomersBasis): OperatorAreaCustomerMeta {
  return {
    asOf: instantText(basis.asOf),
    window: { fromMonth: basis.window.fromMonth, throughMonth: basis.window.throughMonth },
    calculationVersion: AREA_CUSTOMERS_CALCULATION_VERSION,
    firmRoundBuild: martBuildLineageWire(basis.firmRoundLineage),
    eligibilityRoundBuild: martBuildLineageWire(basis.eligibilityRoundLineage),
  };
}

function businessWire({ business, source, customerName }: NamedBusiness): OperatorAreaCustomerBusiness {
  return {
    customer: { workspaceId: bigintText(business.workspaceId), name: customerName },
    registeredBusinessId: bigintText(business.registeredBusinessId),
    businessNumber: business.businessNumber,
    label: business.label,
    source,
    noticeCount: business.noticeCount,
  };
}

export function toOperatorAreaCustomersResponse(view: AreaCustomersView): OperatorAreaCustomersV1Response {
  return {
    areas: view.areas.map((row) => ({
      eligibilityArea: codeReferenceWire(row.area),
      capacity: row.capacity,
      customerBusinessCount: row.customerBusinessCount,
      businesses: row.businesses.map((business) => ({ ...businessWire(business), areaNoticeCount: business.areaNoticeCount })),
    })),
    unknownAreaBusinesses: view.unknownAreaBusinesses.map(businessWire),
    meta: metaWire(view.basis),
  };
}

export function toOperatorCustomerAreaCountsResponse(view: CustomerAreaCountsView): OperatorCustomerAreaCountsV1Response {
  return {
    businesses: view.businesses.map((business) => ({
      registeredBusinessId: bigintText(business.registeredBusinessId),
      source: business.source,
      noticeCount: business.noticeCount,
      areas: business.areas.map((row) => ({
        eligibilityArea: codeReferenceWire(row.area),
        noticeCount: row.noticeCount,
        capacity: row.capacity,
        customerBusinessCount: row.customerBusinessCount,
        countsThisBusiness: row.countsThisBusiness,
      })),
    })),
    meta: metaWire(view.basis),
  };
}
