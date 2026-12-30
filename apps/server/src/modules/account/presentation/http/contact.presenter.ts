/** @module 책임: 운영자 연락처 설정·고객이 읽는 연락처·내 전화번호·운영자가 읽는 고객 연락처 record를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type {
  MyContactPhoneV1Response,
  MyOperatorContactV1Response,
  OperatorContact,
  OperatorContactSettingV1Response,
  OperatorCustomerContactPhoneQuery,
  OperatorCustomerContactPhoneV1Response,
} from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type {
  CustomerContactRecord,
  OperatorContactRecord,
  OperatorContactSettingRecord,
} from "../../application/contact-repository";

function contactWire(record: OperatorContactRecord): OperatorContact {
  return {
    phoneNumber: record.phoneNumber,
    bankAccount: record.bankAccount === null ? null : { ...record.bankAccount },
  };
}

export function toOperatorContactSettingResponse(record: OperatorContactSettingRecord): OperatorContactSettingV1Response {
  return {
    contact: contactWire(record.contact),
    updatedAt: instantText(record.updatedAt),
    updatedByPrincipalId: bigintText(record.updatedByPrincipalId),
  };
}

export function toMyOperatorContactResponse(record: OperatorContactRecord): MyOperatorContactV1Response {
  return { contact: contactWire(record) };
}

export function toMyContactPhoneResponse(phoneNumber: string | null): MyContactPhoneV1Response {
  return { phoneNumber };
}

/** 이름은 물어본 화면에만 싣는다. 응답을 strict하게 읽는 옛 화면은 모르는 key가 오면 화면 전체를 실패로 본다. */
export function toOperatorCustomerContactPhoneResponse(
  record: CustomerContactRecord,
  include: OperatorCustomerContactPhoneQuery["include"],
): OperatorCustomerContactPhoneV1Response {
  const { phoneNumber, contactName } = record;
  return include === "contact-name" ? { phoneNumber, contactName } : { phoneNumber };
}
