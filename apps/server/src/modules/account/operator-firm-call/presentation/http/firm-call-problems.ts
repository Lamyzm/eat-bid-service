/** @module 책임: 업체 통화 use case를 실행하고 예상한 실패를 HTTP 상태로 옮긴다(ADR 0158). 두 controller가 함께 쓴다. */
import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Effect } from "effect";

import type { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { FirmCallTargetNotFound, FirmCallUnavailable, NextContactNotLater, type FirmCallFailure } from "../../application/firm-call-failures";

export async function runFirmCall<A>(runner: EffectRunner, effect: Effect.Effect<A, FirmCallFailure>): Promise<A> {
  try {
    return await runner.run(effect);
  } catch (error) {
    if (error instanceof FirmCallTargetNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
    if (error instanceof NextContactNotLater) throw new BadRequestException({ code: "VALIDATION_ERROR" });
    // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다.
    if (error instanceof FirmCallUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
    throw error;
  }
}
