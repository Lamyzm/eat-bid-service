/** @module 책임: 고객 준비 상태 record를 공개 V1 응답(`MyReadinessV1Response`)으로 직렬화하는 순수 presenter다(#693). */
import type { MyReadinessPass, MyReadinessV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { PassStanding } from "../../../entitlement/domain/pass-standing";
import type { MyReadinessRecord } from "../../application/get-my-readiness";

function passWire(pass: PassStanding): MyReadinessPass {
  switch (pass.kind) {
    case "none":
      return { state: "none" };
    case "active":
      return { state: "active", expiresOn: pass.expiresOn.toString(), endingSoon: pass.endingSoon };
    case "ended":
      return { state: "ended", expiresOn: pass.expiresOn.toString() };
  }
}

export function toMyReadinessResponse(record: MyReadinessRecord): MyReadinessV1Response {
  return {
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      firstEatObservedAt: instantText(business.firstEatObservedAt),
    })),
    pass: passWire(record.pass),
  };
}
