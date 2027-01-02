/** @module 책임: 업체 통화 use case의 결과를 공개 V1 응답으로 옮기고, 받은 통화 결과를 내부 값으로 바꾼다(ADR 0158). */
import {
  maxOperatorCallSeatEntries,
  type OperatorCallFirm,
  type OperatorCallListAddOutcome,
  type OperatorCallListRemoveOutcome,
  type OperatorCallListV1Response,
  type OperatorCallSheetV1Response,
  type OperatorCallStartOutcome,
  type OperatorFirmCall,
  type OperatorFirmHoldOutcome,
  type RecordOperatorCallResultCommand,
} from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../../platform/http/wire";
import { kstDate } from "../../../../procurement/domain/kst-day";
import { spokenSourceOf } from "../../../shared/firm-phones/domain/firm-phone";
import { listedFirmWire } from "../../../shared/listed-firms/presentation/http/listed-firm.presenter";
import type { AddOutcome, HoldOutcome, RemoveOutcome } from "../../application/edit-call-list";
import type { EndedFirmCall, FirmLastContact } from "../../application/firm-call-reader";
import type { CallFirm, CallListView, CallSheetView } from "../../application/read-call-firms";
import type { RecordInput, StartOutcome } from "../../application/run-firm-call";
import type { SeatCustomer } from "../../application/seat-customers";

const seatCustomersWire = (customers: readonly SeatCustomer[]): OperatorCallFirm["seatCustomers"] =>
  customers.slice(0, maxOperatorCallSeatEntries).map((customer) => ({ workspaceId: bigintText(customer.workspaceId), name: customer.name }));

function lastContactWire(contact: FirmLastContact): NonNullable<OperatorCallFirm["lastContact"]> {
  const common = { at: instantText(contact.at), principalId: bigintText(contact.principalId) };
  return contact.kind === "call"
    ? { kind: "call", result: contact.result, ...common }
    : { kind: "note", channel: contact.channel, ...common };
}

function callFirmWire(
  { state, listed, holder, openCall, seatCustomers, seatRecordFirms }: CallFirm,
  asked: { readonly recommendableBids: boolean },
): OperatorCallFirm {
  return {
    supplierPartyId: bigintText(state.supplierPartyId),
    supplierLabel: state.supplierLabel,
    listed: listed === null ? null : listedFirmWire(listed, asked),
    declined: state.declined,
    phone: state.phone === null ? null : {
      ...state.phone, source: spokenSourceOf(state.phone.source), updatedAt: instantText(state.phone.updatedAt),
    },
    nextContactOn: state.nextContactOn,
    lastContact: state.lastContact === null ? null : lastContactWire(state.lastContact),
    holder: holder === null ? null : { principalId: bigintText(holder.principalId), throughOn: holder.throughOn },
    openCall: openCall === null
      ? null
      : { callId: bigintText(openCall.callId), principalId: bigintText(openCall.principalId), startedAt: instantText(openCall.startedAt) },
    seatCustomers: seatCustomersWire(seatCustomers),
    seatRecordFirms: seatRecordFirms.slice(0, maxOperatorCallSeatEntries).map((firm) => ({ ...firm, supplierPartyId: bigintText(firm.supplierPartyId) })),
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

/** `withLastContactedOn`은 연락한 날을 물은 요청이다. 묻지 않은 요청에 실으면 배포가 겹치는 동안의 옛 화면이 응답을 통째로 거부한다. */
export function toCallListResponse(view: CallListView, principalId: bigint, withLastContactedOn: boolean): OperatorCallListV1Response {
  return {
    ...sharedWire(view, principalId),
    firms: view.firms.map((firm) => callFirmWire(firm, { recommendableBids: false })),
    contactedFirms: view.contactedFirms.map(({ supplierPartyId, lastContactedOn, nextContactOn }) => ({
      supplierPartyId: bigintText(supplierPartyId),
      contacted: lastContactedOn !== null,
      ...(withLastContactedOn ? { lastContactedOn } : {}),
      nextContactOn,
    })),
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

export function toCallSheetResponse(view: CallSheetView, principalId: bigint, asked: { readonly recommendableBids: boolean }): OperatorCallSheetV1Response {
  return {
    ...sharedWire(view, principalId),
    firm: callFirmWire(view.firm, asked),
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
