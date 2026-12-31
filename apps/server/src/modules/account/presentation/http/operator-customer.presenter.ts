/** @module 책임: 운영자 고객 목록·고객 한 명을 v1 공개 응답 표현으로 옮긴다 — bigint와 시각을 손실 없는 텍스트로 바꾼다(#384). */
import {
  operatorCustomerPageSize,
  type OperatorCustomerChangesV1Response,
  type OperatorCustomerListBusiness,
  type OperatorCustomerListQuery,
  type OperatorCustomerListV1Response,
  type OperatorCustomerV1Response,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type {
  OperatorCustomerListBusinessView,
  OperatorCustomerPageView,
  OperatorCustomerSummaryView,
  OperatorCustomerView,
  OperatorPassSummary,
} from "../../application/browse-operator-customers";
import type { OperatorCustomerChangeRecord, OperatorCustomerChangesView } from "../../application/operator-customer-changes";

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

function listBusiness(business: OperatorCustomerListBusinessView): OperatorCustomerListBusiness {
  return {
    registeredBusinessId: bigintText(business.registeredBusinessId),
    businessNumber: business.businessNumber,
    registeredAt: instantText(business.registeredAt),
    label: business.supplier.kind === "linked" ? business.supplier.label : null,
    sameNumberCustomers: business.sameNumberCustomers.map((other) => ({ workspaceId: bigintText(other.workspaceId), operatorName: other.operatorName })),
    status: business.status,
  };
}

type ListInclude = OperatorCustomerListQuery["include"];

function item(view: OperatorCustomerSummaryView, include: ListInclude): OperatorCustomerListV1Response["items"][number] {
  return {
    workspaceId: bigintText(view.workspaceId),
    name: view.name,
    createdAt: instantText(view.createdAt),
    loginEmails: [...view.loginEmails],
    payerName: view.pass.payerName,
    businessCount: view.businessCount,
    ...(include === undefined ? {} : { businessSlots: view.businessSlots, businesses: view.businesses.map(listBusiness) }),
    ...(include === "seat-areas" ? { seatAreas: view.seatAreas.map((area) => codeReferenceWire(area)) } : {}),
    sameNumberBusinessCount: view.sameNumberBusinessCount,
    noValueBusinessCount: view.noValueBusinessCount,
    isNew: view.isNew,
    pass: pass(view.pass),
    monthBidCount: view.monthBidCount,
  };
}

/** 칸 수·사업장 목록·맡은 지역과 그 칩 수는 물은 요청에만 싣는다. 배포 사이의 옛 화면은 모르는 key가 있는 응답을 거절한다. */
export function toOperatorCustomerListResponse(view: OperatorCustomerPageView, include: ListInclude): OperatorCustomerListV1Response {
  const { over, unobserved, noArea, ...counts } = view.counts;
  return {
    items: view.items.map((row) => item(row, include)),
    total: view.total,
    page: view.page,
    pageSize: operatorCustomerPageSize,
    counts: {
      ...counts,
      ...(include === undefined ? {} : { over, unobserved }),
      ...(include === "seat-areas" ? { noArea } : {}),
    },
    asOf: instantText(view.asOf),
  };
}

/** 같은 번호 고객의 이름은 물은 요청에만 싣는다(`withNames`). 옛 화면은 고객 번호만 안다. */
export function toOperatorCustomerResponse(view: OperatorCustomerView, withNames = false): OperatorCustomerV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    name: view.name,
    operatorName: view.operatorName,
    createdAt: instantText(view.createdAt),
    members: view.members.map((member) => ({ email: member.email, joinedAt: instantText(member.joinedAt) })),
    businesses: view.businesses.map((business) => {
      const { sameNumberCustomers, ...shown } = listBusiness(business);
      return {
        ...shown,
        sameNumberWorkspaceIds: sameNumberCustomers.map((other) => other.workspaceId),
        ...(withNames ? { sameNumberCustomers } : {}),
        supplierPartyId: business.supplier.kind === "linked" ? bigintText(business.supplier.supplierPartyId) : null,
        learned: business.learned,
        monthBidCount: business.monthBidCount,
      };
    }),
    pass: pass(view.pass),
    asOf: instantText(view.asOf),
  };
}

function change(record: OperatorCustomerChangeRecord): OperatorCustomerChangesV1Response["items"][number] {
  if (record.kind === "new-customer-dismissed") return { kind: record.kind, occurredAt: instantText(record.occurredAt) };
  const base = {
    occurredAt: instantText(record.occurredAt),
    registeredBusinessId: bigintText(record.registeredBusinessId),
    businessNumber: record.businessNumber,
  };
  switch (record.kind) {
    case "business-registered":
      return { ...base, kind: record.kind };
    case "business-revoked":
      return { ...base, kind: record.kind, revoker: record.revoker };
    case "area-changed":
      return {
        ...base,
        kind: record.kind,
        addedCodeValueIds: record.addedCodeValueIds.map((id) => bigintText(id)),
        removedCodeValueIds: record.removedCodeValueIds.map((id) => bigintText(id)),
      };
  }
}

export function toOperatorCustomerChangesResponse(view: OperatorCustomerChangesView): OperatorCustomerChangesV1Response {
  return {
    newCustomer: view.newCustomer.state === "dismissed"
      ? { state: "dismissed", dismissedAt: instantText(view.newCustomer.dismissedAt) }
      : { state: view.newCustomer.state },
    items: view.changes.map(change),
    asOf: instantText(view.asOf),
  };
}
