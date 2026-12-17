/**
 * @module 책임: 운영 할 일 use case 결과를 공개 응답 `OperatorTaskListV1Response`로 옮긴다(#701). bigint는 10진 문자열, 시각은 UTC 텍스트, 날은 KST 날 텍스트다.
 */
import { operatorTaskPageSize, type OperatorTask, type OperatorTaskListV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { OperatorTaskListView, OperatorTaskRecord } from "../../application/list-operator-tasks";
import type { OperatorLastContactRecord, OperatorTaskCustomerRecord, OperatorTaskFirmRecord } from "../../application/operator-task-reader";
import { toOperatorSharedSummary } from "./operator-shared-customer.presenter";

function lastContact(record: OperatorLastContactRecord | null) {
  return record === null ? null : { writtenAt: instantText(record.writtenAt), channel: record.channel };
}

function customer(workspaceId: bigint, record: OperatorTaskCustomerRecord) {
  return { workspaceId: bigintText(workspaceId), name: record.name, lastContact: lastContact(record.lastContact) };
}

function firm(supplierPartyId: bigint, record: OperatorTaskFirmRecord) {
  return {
    supplierPartyId: bigintText(supplierPartyId),
    label: record.label,
    ourCustomers: record.ourCustomers.map((ours) => ({ workspaceId: bigintText(ours.workspaceId), name: ours.name })),
    ourCustomerCount: record.ourCustomerCount,
    lastContact: lastContact(record.lastContact),
  };
}

function task(record: OperatorTaskRecord): OperatorTask {
  switch (record.kind) {
    case "new-customer":
      return {
        kind: record.kind,
        customer: customer(record.workspaceId, record.customer),
        registeredAt: instantText(record.registeredAt),
        sameNumberCustomerCount: record.sameNumberCustomerCount,
        ...(record.shared === undefined ? {} : { shared: toOperatorSharedSummary(record.shared) }),
      };
    case "expiring":
    case "expired":
      return { kind: record.kind, customer: customer(record.workspaceId, record.customer), endsAt: instantText(record.endsAt) };
    case "unset-area":
      return {
        kind: record.kind,
        customer: customer(record.workspaceId, record.customer),
        registeredBusinessId: bigintText(record.registeredBusinessId),
        businessNumber: record.businessNumber,
        businessLabel: record.label,
        supplier: record.supplier,
        registeredAt: instantText(record.registeredAt),
      };
    case "follow-up":
      return {
        kind: record.kind,
        target: record.target.kind === "customer"
          ? { kind: "customer", customer: customer(record.target.workspaceId, record.target.customer) }
          : { kind: "firm", firm: firm(record.target.supplierPartyId, record.target.firm) },
        nextContactOn: record.nextContactOn.toString(),
      };
  }
}

export function toOperatorTaskListResponse(view: OperatorTaskListView): OperatorTaskListV1Response {
  return {
    asOf: instantText(view.asOf),
    today: view.today.toString(),
    page: view.page,
    pageSize: operatorTaskPageSize,
    groups: view.groups.map((group) => ({ kind: group.kind, count: group.count, items: group.items.map(task) })),
  };
}
