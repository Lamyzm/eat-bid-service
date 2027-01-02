/** @module 책임: 업체 줄 하나를 공개 표현으로 옮긴다(ADR 0157). 업체 목록과 통화 응답이 함께 쓴다. */
import type { OperatorListedFirm } from "@eatbid/contracts";

import { bigintText } from "../../../../../../platform/http/wire";
import type { ListedFirm } from "../../application/listed-firms";
import { averageAwardCountText, firmItems, type FirmItems } from "../../domain/firm-standing";

const itemsWire = (items: FirmItems): OperatorListedFirm["items"] =>
  items.kind === "known" ? { kind: "known", items: [...items.items] } : { kind: items.kind };

/**
 * 추천을 받을 수 있는 공고의 수와 그 까닭은 물은 요청에만 싣는다. 배포가 겹치는 동안의 옛 화면은 모르는 key와 까닭이 하나라도 있으면 목록 전체를
 * 읽지 못한다(time-and-value-contracts §7).
 */
export function listedFirmWire({ totals, placement }: ListedFirm, asked: { readonly recommendableBids: boolean }): OperatorListedFirm {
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
    ...asked.recommendableBids ? { recommendableBids: totals.recommendableBids } : {},
    mainAreaCodeValueId: totals.mainArea === null ? null : bigintText(totals.mainArea.codeValueId),
    items: itemsWire(firmItems(totals)),
    standing: placement.standing,
    setAside: placement.setAside.filter((reason) => asked.recommendableBids || reason !== "few-recommendable"),
  };
}
