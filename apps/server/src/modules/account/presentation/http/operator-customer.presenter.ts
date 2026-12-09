/** @module 책임: 운영자 고객 목록·고객 한 명을 v1 공개 응답 표현으로 옮긴다 — bigint와 시각을 손실 없는 텍스트로 바꾼다(#384). */
import { operatorCustomerPageSize, type OperatorCustomerListV1Response, type OperatorCustomerV1Response } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type {
  OperatorCustomerPageView,
  OperatorCustomerSummaryView,
  OperatorCustomerView,
  OperatorPassSummary,
} from "../../application/browse-operator-customers";

function optionalInstant(value: Temporal.Instant | null): string | null {
  return value === null ? null : instantText(value);
}

function pass(summary: OperatorPassSummary): OperatorCustomerV1Response["pass"] {
  return {
    state: summary.state,
    endsAt: optionalInstant(summary.endsAt),
    lastPass: summary.lastPass === null ? null : {
      accountPassId: bigintText(summary.lastPass.accountPassId),
      months: summary.lastPass.months,
      reason: summary.lastPass.reason,
      payerName: summary.lastPass.payerName,
    },
    latestEvent: summary.latestEvent === null ? null : {
      kind: summary.latestEvent.kind,
      accountPassId: bigintText(summary.latestEvent.accountPassId),
      occurredAt: instantText(summary.latestEvent.occurredAt),
      previousEndsAt: optionalInstant(summary.latestEvent.previousEndsAt),
      nextEndsAt: optionalInstant(summary.latestEvent.nextEndsAt),
      cancelableUntil: optionalInstant(summary.latestEvent.cancelableUntil),
    },
  };
}

function item(view: OperatorCustomerSummaryView): OperatorCustomerListV1Response["items"][number] {
  return {
    workspaceId: bigintText(view.workspaceId),
    name: view.name,
    createdAt: instantText(view.createdAt),
    loginEmails: [...view.loginEmails],
    payerName: view.pass.payerName,
    businessCount: view.businessCount,
    sameNumberBusinessCount: view.sameNumberBusinessCount,
    noValueBusinessCount: view.noValueBusinessCount,
    isNew: view.isNew,
    pass: pass(view.pass),
    monthBidCount: view.monthBidCount,
  };
}

export function toOperatorCustomerListResponse(view: OperatorCustomerPageView): OperatorCustomerListV1Response {
  return {
    items: view.items.map(item),
    total: view.total,
    page: view.page,
    pageSize: operatorCustomerPageSize,
    counts: view.counts,
    asOf: instantText(view.asOf),
  };
}

export function toOperatorCustomerResponse(view: OperatorCustomerView): OperatorCustomerV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    name: view.name,
    operatorName: view.operatorName,
    createdAt: instantText(view.createdAt),
    members: view.members.map((member) => ({ email: member.email, joinedAt: instantText(member.joinedAt) })),
    businesses: view.businesses.map((business) => ({
      registeredBusinessId: bigintText(business.registeredBusinessId),
      businessNumber: business.businessNumber,
      registeredAt: instantText(business.registeredAt),
      label: business.supplier.kind === "linked" ? business.supplier.label : null,
      supplierPartyId: business.supplier.kind === "linked" ? bigintText(business.supplier.supplierPartyId) : null,
      learned: business.learned,
      sameNumberWorkspaceIds: business.sameNumberWorkspaceIds.map((id) => bigintText(id)),
      monthBidCount: business.monthBidCount,
      status: business.status,
    })),
    pass: pass(view.pass),
    asOf: instantText(view.asOf),
  };
}
