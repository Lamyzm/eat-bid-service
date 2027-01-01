/** @module 책임: 업체 통화 use case의 결과를 공개 V1 응답으로 옮기고, 받은 통화 결과를 내부 값으로 바꾼다(ADR 0158). */
import type {
  OperatorCallFirm,
  OperatorCallListAddOutcome,
  OperatorCallListRemoveOutcome,
  OperatorCallListV1Response,
  OperatorCallSheetV1Response,
  OperatorCallStartOutcome,
  OperatorFirmCall,
  OperatorFirmHoldOutcome,
  RecordOperatorCallResultCommand,
} from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../../platform/http/wire";
import { kstDate } from "../../../../procurement/domain/kst-day";
import { listedFirmWire } from "../../../shared/listed-firms/presentation/http/listed-firm.presenter";
import type { AddOutcome, HoldOutcome, RemoveOutcome } from "../../application/edit-call-list";
import type { EndedFirmCall, FirmLastContact } from "../../application/firm-call-reader";
import type { CallFirm, CallListView, CallSheetView } from "../../application/read-call-firms";
import type { RecordInput, StartOutcome } from "../../application/run-firm-call";
import type { SeatCustomer } from "../../application/seat-customers";

// 상한은 계약(`firm-call.resource.ts`)과 같은 값이다. 넘으면 먼저 온 것만 싣는다.
const MAX_SEAT_ENTRIES = 100;

const seatCustomersWire = (customers: readonly SeatCustomer[]): OperatorCallFirm["seatCustomers"] =>
  customers.slice(0, MAX_SEAT_ENTRIES).map((customer) => ({ workspaceId: bigintText(customer.workspaceId), name: customer.name }));

function lastContactWire(contact: FirmLastContact): NonNullable<OperatorCallFirm["lastContact"]> {
  const common = { at: instantText(contact.at), principalId: bigintText(contact.principalId) };
  return contact.kind === "call"
    ? { kind: "call", result: contact.result, ...common }
    : { kind: "note", channel: contact.channel, ...common };
}

function callFirmWire({ state, listed, holder, openCall, seatCustomers, seatRecordFirms }: CallFirm): OperatorCallFirm {
  return {
    supplierPartyId: bigintText(state.supplierPartyId),
    supplierLabel: state.supplierLabel,
    listed: listed === null ? null : listedFirmWire(listed),
    declined: state.declined,
    phone: state.phone === null ? null : { ...state.phone, updatedAt: instantText(state.phone.updatedAt) },
    nextContactOn: state.nextContactOn,
    lastContact: state.lastContact === null ? null : lastContactWire(state.lastContact),
    holder: holder === null ? null : { principalId: bigintText(holder.principalId), throughOn: holder.throughOn },
    openCall: openCall === null
      ? null
      : { callId: bigintText(openCall.callId), principalId: bigintText(openCall.principalId), startedAt: instantText(openCall.startedAt) },
    seatCustomers: seatCustomersWire(seatCustomers),
    seatRecordFirms: seatRecordFirms.slice(0, MAX_SEAT_ENTRIES).map((firm) => ({ ...firm, supplierPartyId: bigintText(firm.supplierPartyId) })),
  };
}

const sharedWire = (view: CallListView | CallSheetView, principalId: bigint) => ({
  asOf: instantText(view.asOf),
  today: view.today,
  me: bigintText(principalId),
  callers: view.operators.map((operator) => ({ principalId: bigintText(operator.principalId), name: operator.name })),
  period: view.build === null ? null : { fromKst: view.build.fromKst, throughKst: view.build.throughKst },
  areas: view.areas.map((area) => codeReferenceWire(area)),
});

export function toCallListResponse(view: CallListView, principalId: bigint): OperatorCallListV1Response {
  return {
    ...sharedWire(view, principalId),
    firms: view.firms.map(callFirmWire),
    contactedFirms: view.contactedFirms.map((firm) => ({ ...firm, supplierPartyId: bigintText(firm.supplierPartyId) })),
  };
}

const endedCallWire = (call: EndedFirmCall): OperatorFirmCall => ({
  callId: bigintText(call.callId),
  principalId: bigintText(call.principalId),
  startedAt: instantText(call.startedAt),
  endedAt: instantText(call.endedAt),
  result: call.result,
  difficulties: [...call.difficulties],
  noteId: call.noteId === null ? null : bigintText(call.noteId),
});

export function toCallSheetResponse(view: CallSheetView, principalId: bigint): OperatorCallSheetV1Response {
  return {
    ...sharedWire(view, principalId),
    firm: callFirmWire(view.firm),
    place: view.place,
    calls: view.calls.map(endedCallWire),
    closestNextRank: view.closestNextRank === null
      ? null
      : { ...view.closestNextRank, auctionAttemptId: bigintText(view.closestNextRank.auctionAttemptId) },
  };
}

export const addOutcomeWire = (outcome: AddOutcome): OperatorCallListAddOutcome =>
  outcome.kind === "seat-taken" ? { kind: "seat-taken", customers: seatCustomersWire(outcome.customers) } : outcome;

const onCallWire = (outcome: { readonly principalId: bigint }) => ({ kind: "on-call" as const, principalId: bigintText(outcome.principalId) });

export function startOutcomeWire(outcome: StartOutcome): OperatorCallStartOutcome {
  switch (outcome.kind) {
    case "seat-taken": return { kind: "seat-taken", customers: seatCustomersWire(outcome.customers) };
    case "started": return { kind: "started", callId: bigintText(outcome.callId) };
    case "on-call": return onCallWire(outcome);
    case "held-by-other": return { kind: "held-by-other", principalId: bigintText(outcome.principalId), throughOn: outcome.throughOn };
    case "declined":
    case "no-phone":
    case "full": return { kind: outcome.kind };
  }
}

export const removeOutcomeWire = (outcome: RemoveOutcome): OperatorCallListRemoveOutcome =>
  outcome.kind === "on-call" ? onCallWire(outcome) : outcome;

export const holdOutcomeWire = (outcome: HoldOutcome): OperatorFirmHoldOutcome => outcome.kind === "on-call" ? onCallWire(outcome) : outcome;

export function recordInputOf(command: RecordOperatorCallResultCommand): Omit<RecordInput, "callId" | "principalId"> {
  return {
    result: command.result,
    difficulties: command.difficulties,
    memo: command.memo,
    nextContactOn: command.result === "refused" || command.nextContactOn === null ? null : kstDate(command.nextContactOn),
  };
}
