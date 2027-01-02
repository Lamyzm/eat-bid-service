/** @module 책임: 업체 전화번호 칸을 공개 응답으로, 화면이 본 시각을 use case 입력으로 옮긴다(ADR 0160). */
import type { OperatorFirmPhoneEntrySeenQuery, OperatorFirmPhoneHoldersV1Response, OperatorFirmPhonesV1Response } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import type { FirmPhoneEntry } from "../../../shared/firm-phones/domain/firm-phone";
import type { FirmPhones } from "../../application/manage-firm-phones";

const entryWire = (entry: FirmPhoneEntry): OperatorFirmPhonesV1Response["phones"][number] => ({ ...entry, updatedAt: instantText(entry.updatedAt) });

export function toFirmPhonesResponse(phones: FirmPhones): OperatorFirmPhonesV1Response {
  return { supplierPartyId: bigintText(phones.supplierPartyId), phones: phones.entries.map(entryWire) };
}

export const toFirmPhoneHoldersResponse = (ids: readonly bigint[]): OperatorFirmPhoneHoldersV1Response => ({ supplierPartyIds: ids.map((id) => bigintText(id)) });

export const seenEntryOf = ({ seen }: OperatorFirmPhoneEntrySeenQuery): Temporal.Instant | null => seen === "none" ? null : Temporal.Instant.from(seen);
