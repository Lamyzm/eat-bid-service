/** @module 책임: 운영자 확인 대상 목록과 넣기·빼기 결과를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type {
  ValueCheckCommandResult,
  ValueCheckStatus as ValueCheckStatusWire,
  ValueCheckTarget,
  ValueCheckTargetsV1Response,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { ValueCheckOutcome, ValueCheckStatus, ValueCheckTargetView } from "../../application/administer-value-check";

function statusWire(status: ValueCheckStatus): ValueCheckStatusWire {
  switch (status.kind) {
    case "pending":
      return { kind: "pending" };
    case "computing":
      return { kind: "computing", startedAt: instantText(status.startedAt) };
    case "done":
      return { kind: "done", startedAt: instantText(status.startedAt), finishedAt: instantText(status.finishedAt) };
    case "failed":
      return { kind: "failed", startedAt: instantText(status.startedAt), failureCategory: status.failureCategory };
  }
}

function targetWire(view: ValueCheckTargetView): ValueCheckTarget {
  return {
    valueCheckTargetId: bigintText(view.valueCheckTargetId),
    firm: {
      supplierPartyId: bigintText(view.supplierPartyId),
      supplierLabel: view.supplierLabel,
      businessNumber: view.businessNumber,
    },
    reason: view.reason,
    addedAt: instantText(view.addedAt),
    addedByPrincipalId: bigintText(view.addedByPrincipalId),
    status: statusWire(view.status),
  };
}

export function toValueCheckTargetsResponse(record: {
  readonly targets: readonly ValueCheckTargetView[];
  readonly asOf: Temporal.Instant;
}): ValueCheckTargetsV1Response {
  return { targets: record.targets.map(targetWire), asOf: instantText(record.asOf) };
}

export function toValueCheckCommandResult(outcome: ValueCheckOutcome): ValueCheckCommandResult {
  switch (outcome.kind) {
    case "added":
      return { kind: "added", target: targetWire(outcome.target) };
    case "removed":
      return { kind: "removed", removedAt: instantText(outcome.removedAt) };
    case "rejected": {
      const { rejection } = outcome;
      return {
        kind: "rejected",
        rejection: rejection.reason === "already-checking"
          ? { reason: rejection.reason, valueCheckTargetId: bigintText(rejection.valueCheckTargetId) }
          : { reason: rejection.reason },
      };
    }
  }
}
