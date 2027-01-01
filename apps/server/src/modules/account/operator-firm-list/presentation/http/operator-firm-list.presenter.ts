/** @module 책임: 운영자 업체 목록과 기준을 공개 V1 응답으로 옮기고, 받은 기준을 내부 값으로 바꾼다(ADR 0157). */
import type {
  OperatorFirmListRuleCommand,
  OperatorFirmListRuleV1Response,
  OperatorFirmListV1Response,
  OperatorListedFirm,
} from "@eatbid/contracts";
import { canonicalDecimal, ratio } from "@eatbid/domain";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { FirmListRuleRecord } from "../../application/firm-list-store";
import type { FirmListView, ListedFirm } from "../../application/read-firm-list";
import { averageAwardCountText, firmItems, type FirmItems, type FirmListRule } from "../../domain/firm-standing";

const itemsWire = (items: FirmItems): OperatorListedFirm["items"] =>
  items.kind === "known" ? { kind: "known", items: [...items.items] } : { kind: items.kind };

function firmWire({ totals, placement }: ListedFirm): OperatorListedFirm {
  return {
    supplierPartyId: bigintText(totals.supplierPartyId),
    supplierLabel: totals.supplierLabel,
    bidCount: totals.bidCount,
    awardedCount: totals.awardedCount,
    averageAwardCount: averageAwardCountText(totals.averageAwardCount),
    nextRankCount: totals.nextRankCount,
    belowFloorCount: totals.belowFloorCount,
    awardedAmount: totals.awardedAmount,
    lastOpenedOn: totals.lastOpenedOn,
    highBids: totals.highBids === null
      ? null
      : { bidCount: totals.highBids.bidCount, awardedCount: totals.highBids.awardedCount },
    mainAreaCodeValueId: totals.mainArea === null ? null : bigintText(totals.mainArea.codeValueId),
    items: itemsWire(firmItems(totals)),
    standing: placement.standing,
    setAside: [...placement.setAside],
  };
}

export function toFirmListRuleResponse(rule: FirmListRuleRecord): OperatorFirmListRuleV1Response {
  return {
    minimumBidCount: rule.minimumBidCount,
    minimumAverageAwardCount: rule.minimumAverageAwardCount,
    awardShareBelow: { value: rule.awardShareBelow, unit: "ratio" },
    activeWithinDays: rule.activeWithinDays,
    highBidFloorMultiplier: rule.highBidFloorMultiplier,
    singleSeatShare: { value: rule.singleSeatShare, unit: "ratio" },
    excludedAreaCodeValueIds: rule.excludedAreaCodeValueIds.map((id) => bigintText(id)),
    changedAt: instantText(rule.changedAt),
  };
}

export function toFirmListResponse(view: FirmListView): OperatorFirmListV1Response {
  const { build } = view;
  return {
    period: build === null ? null : { fromKst: build.fromKst, throughKst: build.throughKst },
    lineage: martBuildLineageWire(build?.lineage ?? null),
    rule: view.rule === null ? null : toFirmListRuleResponse(view.rule),
    countedHighBidFloorMultiplier: build?.highBidFloorMultiplier ?? null,
    areas: view.areas.map((area) => codeReferenceWire(area)),
    firms: view.firms.map(firmWire),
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
  };
}
