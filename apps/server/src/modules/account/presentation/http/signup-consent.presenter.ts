/** @module 책임: 내 수신 동의·첫 화면 시각 record를 공개 V1 응답으로 직렬화하는 순수 presenter다(#1090). */
import type { MyMarketingConsentV1Response, MyWelcomeV1Response } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import { instantText } from "../../../../platform/http/wire";
import type { MarketingConsentRecord } from "../../application/account-repository";

export function toMyMarketingConsentResponse(record: MarketingConsentRecord): MyMarketingConsentV1Response {
  return { granted: record.granted, changedAt: instantText(record.changedAt) };
}

export function toMyWelcomeResponse(welcomedAt: Temporal.Instant | null): MyWelcomeV1Response {
  return { welcomedAt: instantText(welcomedAt) };
}
