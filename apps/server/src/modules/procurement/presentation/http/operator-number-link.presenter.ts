/** @module 책임: 학습 업체 정하기와 연결 계정 미리 보기·정하기·바꾸기·취소 결과를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type {
  LearnedFirmDesignation,
  LearnedFirmDesignationResult,
  NumberLinkCommandResult,
  NumberLinkDecision,
  NumberLinkSituation,
  SupplierFirm,
} from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { NumberLinkOutcome, NumberLinkSituation as SituationRecord } from "../../application/administer-number-link";
import type { LearnedFirmDesignationOutcome } from "../../application/designate-learned-firm";
import type { LearnedPickDesignationRecord } from "../../application/learned-pick-designation-store";
import type { FirmDescription, NumberLinkDecisionRecord } from "../../application/number-link-store";

function firmWire(firm: FirmDescription | null): SupplierFirm | null {
  return firm === null
    ? null
    : { supplierPartyId: bigintText(firm.supplierPartyId), supplierLabel: firm.supplierLabel, businessNumber: firm.businessNumber };
}

function designationWire(record: LearnedPickDesignationRecord): LearnedFirmDesignation {
  return {
    learnedPickDesignationId: bigintText(record.learnedPickDesignationId),
    workspaceId: bigintText(record.workspaceId),
    supplierPartyId: bigintText(record.supplierPartyId),
    designatedAt: instantText(record.designatedAt),
    designatedByPrincipalId: bigintText(record.designatedByPrincipalId),
    cause: record.cause,
  };
}

function decisionWire(record: NumberLinkDecisionRecord): NumberLinkDecision {
  return {
    businessNumberLinkId: bigintText(record.businessNumberLinkId),
    businessNumber: record.businessNumber,
    workspaceId: bigintText(record.workspaceId),
    decidedAt: instantText(record.decidedAt),
    decidedByPrincipalId: bigintText(record.decidedByPrincipalId),
    cause: record.cause,
    cancelledAt: record.cancelledAt === null ? null : instantText(record.cancelledAt),
  };
}

export function toNumberLinkSituation(record: SituationRecord): NumberLinkSituation {
  return {
    businessNumber: record.businessNumber,
    currentDecision: record.currentDecision === null ? null : decisionWire(record.currentDecision),
    effects: record.effects.map((effect) => ({
      workspace: { workspaceId: bigintText(effect.workspaceId), name: effect.workspaceName },
      registeredBusinessId: bigintText(effect.registeredBusinessId),
      firm: firmWire(effect.firm),
      holdsBefore: effect.holdsBefore,
      holdsAfter: effect.holdsAfter,
      learnedFirmBefore: firmWire(effect.learnedFirmBefore),
      learnedFirmAfter: firmWire(effect.learnedFirmAfter),
    })),
  };
}

export function toNumberLinkCommandResult(outcome: NumberLinkOutcome): NumberLinkCommandResult {
  switch (outcome.kind) {
    case "linked":
    case "cancelled":
      return { kind: outcome.kind, decision: decisionWire(outcome.decision), situation: toNumberLinkSituation(outcome.situation) };
    case "rejected": {
      const { rejection } = outcome;
      switch (rejection.reason) {
        case "already-decided":
          return { kind: "rejected", rejection: { reason: rejection.reason, decidedWorkspaceId: bigintText(rejection.decidedWorkspaceId) } };
        case "past-deadline":
          return { kind: "rejected", rejection: { reason: rejection.reason, deadline: instantText(rejection.deadline) } };
        default:
          return { kind: "rejected", rejection: { reason: rejection.reason } };
      }
    }
  }
}

export function toLearnedFirmDesignationResult(outcome: LearnedFirmDesignationOutcome): LearnedFirmDesignationResult {
  return outcome.kind === "designated"
    ? { kind: "designated", designation: designationWire(outcome.designation) }
    : { kind: "rejected", rejection: { reason: outcome.rejection.reason } };
}
