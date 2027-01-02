/** @module 책임: 운영자 업체 목록과 기준을 공개 V1 응답으로 옮기고, 받은 기준을 내부 값으로 바꾼다(ADR 0157). */
import type {
  OperatorFirmListRuleCommand,
  OperatorFirmListRuleV1Response,
  OperatorFirmListV1Response,
} from "@eatbid/contracts";
import { canonicalDecimal, ratio } from "@eatbid/domain";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { FirmListRuleRecord } from "../../../shared/listed-firms/application/listed-firm-store";
import type { FirmListRule } from "../../../shared/listed-firms/domain/firm-standing";
import { listedFirmWire } from "../../../shared/listed-firms/presentation/http/listed-firm.presenter";
import type { FirmListView } from "../../application/read-firm-list";

export function toFirmListRuleResponse(rule: FirmListRuleRecord): OperatorFirmListRuleV1Response {
  return {
    minimumBidCount: rule.minimumBidCount,
    minimumAverageAwardCount: rule.minimumAverageAwardCount,
    awardShareBelow: { value: rule.awardShareBelow, unit: "ratio" },
    activeWithinDays: rule.activeWithinDays,
    highBidFloorMultiplier: rule.highBidFloorMultiplier,
    singleSeatShare: { value: rule.singleSeatShare, unit: "ratio" },
    excludedAreaCodeValueIds: rule.excludedAreaCodeValueIds.map((id) => bigintText(id)),
    recommendableShareBelow: rule.recommendableShareBelow === null ? null : { value: rule.recommendableShareBelow, unit: "ratio" },
    changedAt: instantText(rule.changedAt),
  };
}

/** 목록의 기준이다. 옛 화면은 모르는 key가 있으면 읽지 못하므로 묻지 않은 요청에는 새 기준을 싣지 않는다. */
function listRuleWire(rule: FirmListRuleRecord, asked: { readonly recommendableBids: boolean }): OperatorFirmListRuleV1Response {
  const { recommendableShareBelow, ...known } = toFirmListRuleResponse(rule);
  return asked.recommendableBids ? { ...known, recommendableShareBelow } : known;
}

export function toFirmListResponse(view: FirmListView, asked: { readonly recommendableBids: boolean }): OperatorFirmListV1Response {
  const { build } = view;
  return {
    period: build === null ? null : { fromKst: build.fromKst, throughKst: build.throughKst },
    lineage: martBuildLineageWire(build?.lineage ?? null),
    rule: view.rule === null ? null : listRuleWire(view.rule, asked),
    countedHighBidFloorMultiplier: build?.highBidFloorMultiplier ?? null,
    areas: view.areas.map((area) => codeReferenceWire(area)),
    firms: view.firms.map((firm) => listedFirmWire(firm, asked)),
    asOf: instantText(view.asOf),
  };
}

export function firmListRuleOf(command: OperatorFirmListRuleCommand): FirmListRule {
  return {
    minimumBidCount: command.minimumBidCount,
    minimumAverageAwardCount: canonicalDecimal(command.minimumAverageAwardCount, 1),
    awardShareBelow: ratio(canonicalDecimal(command.awardShareBelow.value, 6)),
    activeWithinDays: command.activeWithinDays,
    highBidFloorMultiplier: canonicalDecimal(command.highBidFloorMultiplier, 4),
    singleSeatShare: ratio(canonicalDecimal(command.singleSeatShare.value, 6)),
    excludedAreaCodeValueIds: command.excludedAreaCodeValueIds.map(BigInt),
    recommendableShareBelow: command.recommendableShareBelow === null ? null : ratio(canonicalDecimal(command.recommendableShareBelow.value, 6)),
  };
}
