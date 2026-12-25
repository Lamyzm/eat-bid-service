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
    // 목록에는 나오지 않는 갈래다. 나오면 배포된 web이 모르는 상태 대신 계산 전으로 낸다.
    case "not-received":
      return { state: "not-computed" };
    default:
      return { state: cell.kind };
  }
}

/** `showsNotOpened`는 `include=not-opened`다. 이 상태를 모르는 옛 web에는 계산 전으로 낸다. */
export function businessCellWire(entry: BidBoardBusinessCellRecord, showsNotOpened: boolean): BidBoardBusinessCellWire {
  const cell = entry.cell.kind === "not-opened" && !showsNotOpened ? { kind: "not-computed" as const } : entry.cell;
  return { registeredBusinessId: bigintText(entry.registeredBusinessId), cell: cellWire(cell) };
}
