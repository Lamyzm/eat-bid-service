/** @module 책임: 값 받기 record를 공개 V1 응답으로 옮기는 순수 presenter다. 값, 순서, 다른 계정의 배정은 싣지 않는다(ADR 0147). */
import type { ReceiveMyAuctionValuesV1Response } from "@eatbid/contracts";

import { bigintText } from "../../../../../platform/http/wire";
import type { ReceiveAuctionValuesRecord } from "../../application/receive-auction-values";

export function toReceivedValuesResponse(record: ReceiveAuctionValuesRecord): ReceiveMyAuctionValuesV1Response {
  if (record.state === "not-open") return { state: "not-open" };
  return {
    state: "open",
    businesses: record.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), result: business.result })),
  };
}
