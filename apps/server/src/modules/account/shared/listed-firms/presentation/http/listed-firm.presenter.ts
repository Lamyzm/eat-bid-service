/** @module 책임: 업체 줄 하나를 공개 표현으로 옮긴다(ADR 0157). 업체 목록과 통화 응답이 함께 쓴다. */
import type { OperatorListedFirm } from "@eatbid/contracts";

import { bigintText } from "../../../../../../platform/http/wire";
import type { ListedFirm } from "../../application/listed-firms";
import { averageAwardCountText, firmItems, type FirmItems } from "../../domain/firm-standing";

const itemsWire = (items: FirmItems): OperatorListedFirm["items"] =>
  items.kind === "known" ? { kind: "known", items: [...items.items] } : { kind: items.kind };

export function listedFirmWire({ totals, placement }: ListedFirm): OperatorListedFirm {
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
