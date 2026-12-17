/**
 * @module 책임: 업체 한 곳 운영 판 use case 결과를 공개 응답으로 옮긴다(#712). bigint는 10진 문자열, 시각은 UTC 텍스트다.
 */
import type { OperatorFirmV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { OperatorFirmDeclineChangeRecord, OperatorFirmView } from "../../application/operator-firm-sales";

function change(record: OperatorFirmDeclineChangeRecord): OperatorFirmV1Response["decline"]["changes"][number] {
  const common = { changedAt: instantText(record.changedAt), changedByPrincipalId: bigintText(record.changedByPrincipalId) };
  return record.declined ? { declined: true, reason: record.reason, ...common } : { declined: false, ...common };
}

export function toOperatorFirmResponse(view: OperatorFirmView): OperatorFirmV1Response {
  return {
    asOf: instantText(view.asOf),
    firm: {
      supplierPartyId: bigintText(view.supplierPartyId),
      supplierLabel: view.label,
      businessNumber: view.businessNumber,
    },
    region: view.region,
    ourCustomers: view.ourCustomers.map((customer) => ({
      workspaceId: bigintText(customer.workspaceId),
      name: customer.name,
      standing: customer.standing,
      endsAt: customer.endsAt === null ? null : instantText(customer.endsAt),
    })),
    ourCustomerCount: view.ourCustomerCount,
    decline: { changes: view.declineChanges.map(change) },
    phone: view.phone === null ? null : { phoneNumber: view.phone.phoneNumber, updatedAt: instantText(view.phone.updatedAt) },
    valueCheckReason: view.valueCheckReason,
  };
}
