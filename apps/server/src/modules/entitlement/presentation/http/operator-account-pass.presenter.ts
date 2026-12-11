/** @module 책임: 운영자 이용권 판·자리 판·명령 결과·일괄 연장 결과를 v1 공개 응답 표현으로 옮긴다 — bigint와 시각을 손실 없는 텍스트로 바꾼다. */
import type {
  AccountPassCommandResult,
  AccountPassRejection,
  AccountPassSeatCommandResult,
  AccountPassSeatTarget,
  BulkAccountPassExtensionResult,
  OperatorAccountPassSeatsV1Response,
  OperatorAccountPassV1Response,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { SeatTarget } from "../../application/account-pass-store";
import type { AccountPassSeatCommandOutcome, OperatorAccountPassSeatsView } from "../../application/administer-account-pass-seats";
import type {
  AccountPassCommandOutcome,
  AccountPassRejectionRecord,
  BulkExtensionItem,
  OperatorAccountPassView,
} from "../../application/administer-account-passes";

function optionalInstant(value: Temporal.Instant | null): string | null {
  return value === null ? null : instantText(value);
}

function optionalId(value: bigint | null): string | null {
  return value === null ? null : bigintText(value);
}

export function toOperatorAccountPassResponse(view: OperatorAccountPassView): OperatorAccountPassV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    passes: view.passes.map((pass) => ({
      accountPassId: bigintText(pass.accountPassId),
      startsAt: instantText(pass.startsAt),
      endsAt: instantText(pass.endsAt),
      reason: pass.reason,
      payerName: pass.payerName,
      memo: pass.memo,
      createdAt: instantText(pass.createdAt),
      createdByPrincipalId: optionalId(pass.createdByPrincipalId),
      canceledAt: optionalInstant(pass.canceledAt),
      cancelableUntil: optionalInstant(pass.cancelableUntil),
    })),
    events: view.events.map((event) => ({
      kind: event.kind,
      accountPassId: bigintText(event.accountPassId),
      occurredAt: instantText(event.occurredAt),
      actorPrincipalId: optionalId(event.actorPrincipalId),
      reason: event.reason,
      payerName: event.payerName,
      memo: event.memo,
      previousEndsAt: optionalInstant(event.previousEndsAt),
      nextEndsAt: optionalInstant(event.nextEndsAt),
    })),
    asOf: instantText(view.asOf),
  };
}

function seatTarget(seat: SeatTarget): AccountPassSeatTarget {
  return { regionCodeValueId: bigintText(seat.regionCodeValueId), item: seat.item };
}

function rejection(record: AccountPassRejectionRecord): AccountPassRejection {
  switch (record.reason) {
    case "pass-active":
    case "termination-after-pass-end":
      return { reason: record.reason, endsAt: instantText(record.endsAt) };
    case "cancel-deadline-passed":
      return { reason: record.reason, deadline: instantText(record.deadline) };
    case "seat-taken":
      return {
        reason: record.reason,
        conflicts: record.conflicts.map((conflict) => ({
          seat: seatTarget(conflict.seat),
          regionLabel: conflict.regionLabel,
          holder: { workspaceId: bigintText(conflict.holder.workspaceId), name: conflict.holder.name },
          holderEndsAt: instantText(conflict.holderEndsAt),
        })),
      };
    case "region-not-eligibility-area":
      return { reason: record.reason, regionCodeValueId: bigintText(record.regionCodeValueId) };
    case "item-not-observed":
      return { reason: record.reason, item: record.item };
    default:
      return { reason: record.reason };
  }
}

export function toOperatorAccountPassSeatsResponse(view: OperatorAccountPassSeatsView): OperatorAccountPassSeatsV1Response {
  return {
    workspaceId: bigintText(view.workspaceId),
    seats: view.seats.map((seat) => ({
      marketSeatId: bigintText(seat.marketSeatId),
      regionCodeValueId: bigintText(seat.regionCodeValueId),
      regionCode: seat.region.code,
      regionLabel: seat.region.label,
      item: seat.item,
      startsAt: instantText(seat.startsAt),
      endsAt: instantText(seat.endsAt),
    })),
    asOf: instantText(view.asOf),
  };
}

export function toAccountPassSeatCommandResult(outcome: AccountPassSeatCommandOutcome): AccountPassSeatCommandResult {
  return outcome.kind === "saved"
    ? { kind: "saved", seats: toOperatorAccountPassSeatsResponse(outcome.seats) }
    : { kind: "rejected", rejection: rejection(outcome.rejection) };
}

export function toAccountPassCommandResult(outcome: AccountPassCommandOutcome): AccountPassCommandResult {
  return outcome.kind === "saved"
    ? { kind: "saved", accountPass: toOperatorAccountPassResponse(outcome.accountPass) }
    : { kind: "rejected", rejection: rejection(outcome.rejection) };
}

function bulkItem(item: BulkExtensionItem): BulkAccountPassExtensionResult["items"][number] {
  const workspaceId = bigintText(item.workspaceId);
  switch (item.kind) {
    case "extended":
      return { kind: "extended", workspaceId, previousEndsAt: instantText(item.previousEndsAt), endsAt: instantText(item.endsAt) };
    case "already-extended":
      return { kind: "already-extended", workspaceId, endsAt: instantText(item.endsAt) };
    case "rejected":
      return { kind: "rejected", workspaceId, rejection: rejection(item.rejection) };
    case "not-found":
      return { kind: "not-found", workspaceId };
  }
}

export function toBulkAccountPassExtensionResult(requestId: string, items: readonly BulkExtensionItem[]): BulkAccountPassExtensionResult {
  return { requestId, items: items.map(bulkItem) };
}
