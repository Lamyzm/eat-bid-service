/** @module 책임: 업체 12달 합계를 읽는 port를 Drizzle 구현에 잇는 Nest 조립만 담당한다(ADR 0157). 합계를 쓰는 기능 모듈이 import한다. */
import { Module } from "@nestjs/common";

import type { FirmPeriodReader } from "./application/firm-period-reader";
import { DrizzleFirmPeriodReader } from "./infrastructure/drizzle/drizzle-firm-period-reader";

export const FIRM_PERIOD_READER = Symbol("FIRM_PERIOD_READER");

@Module({
  providers: [{ provide: FIRM_PERIOD_READER, useFactory: (): FirmPeriodReader => new DrizzleFirmPeriodReader() }],
  exports: [FIRM_PERIOD_READER],
})
export class FirmPeriodModule {}
