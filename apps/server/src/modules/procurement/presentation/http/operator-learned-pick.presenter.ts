/** @module 책임: 운영자 학습 맞춤 스위치 목록과 켜기·끄기 결과를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type {
  LearnedPickSwitchCommandResult,
  OperatorLearnedPickSwitch,
  OperatorLearnedPickSwitchesV1Response,
} from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { LearnedPickSwitchOutcome, LearnedPickSwitchView } from "../../application/administer-learned-pick-switch";
import type { Temporal } from "@eatbid/domain";

function switchWire(view: LearnedPickSwitchView): OperatorLearnedPickSwitch {
  return {
    workspace: { workspaceId: bigintText(view.workspaceId), name: view.workspaceName },
    firm: {
      supplierPartyId: bigintText(view.supplierPartyId),
      supplierLabel: view.supplierLabel,
      businessNumber: view.businessNumber,
    },
    enabledAt: instantText(view.enabledAt),
    enabledByPrincipalId: bigintText(view.enabledByPrincipalId),
    linked: view.linked,
  };
}

export function toOperatorLearnedPickSwitchesResponse(record: {
  readonly switches: readonly LearnedPickSwitchView[];
  readonly asOf: Temporal.Instant;
}): OperatorLearnedPickSwitchesV1Response {
  return { switches: record.switches.map(switchWire), asOf: instantText(record.asOf) };
}

export function toLearnedPickSwitchCommandResult(outcome: LearnedPickSwitchOutcome): LearnedPickSwitchCommandResult {
  switch (outcome.kind) {
    case "enabled":
      return { kind: "enabled", switch: switchWire(outcome.switch) };
    case "disabled":
      return { kind: "disabled", disabledAt: instantText(outcome.disabledAt) };
    case "rejected": {
      const { rejection } = outcome;
      return {
        kind: "rejected",
        rejection: rejection.reason === "workspace-has-enabled-firm"
          ? { reason: rejection.reason, enabledSupplierPartyId: bigintText(rejection.enabledSupplierPartyId) }
          : { reason: rejection.reason },
      };
    }
  }
}
