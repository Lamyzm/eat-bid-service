/** @module 책임: 넣을 공고 사업장 값 칸·쪽 머리 application record를 공개 V1 wire로 옮기는 순수 presenter다. */
import { businessValueMethodWire } from "./business-bid-value.presenter";
import type { BidBoardBusinessCellWire, BidBoardNationalReasonWire, BidBoardValueCellWire } from "@eatbid/contracts";

import { bigintText } from "../../../../platform/http/wire";
import type { BidBoardBusinessCellRecord, BidBoardCellRecord, BidBoardNationalReason } from "../../application/bid-board-cells";
import { learnedPositionWire } from "./learned-pick.presenter";

function nationalReasonWire(reason: BidBoardNationalReason): BidBoardNationalReasonWire {
  return reason.kind === "few-bids" ? { reason: "few-bids", bidCount: reason.bidCount } : { reason: "first-item" };
}

export function cellWire(cell: BidBoardCellRecord): BidBoardValueCellWire {
  switch (cell.kind) {
    case "value":
      return {
        state: "value",
        method: businessValueMethodWire(cell.value.method),
        position: learnedPositionWire(cell.value.position),
        nationalReason: cell.nationalReason === null ? null : nationalReasonWire(cell.nationalReason),
      };
    case "not-receiving":
      return { state: "not-receiving", reason: cell.reason };
    default:
      return { state: cell.kind };
  }
}

export function businessCellWire(entry: BidBoardBusinessCellRecord): BidBoardBusinessCellWire {
  return { registeredBusinessId: bigintText(entry.registeredBusinessId), cell: cellWire(entry.cell) };
}
