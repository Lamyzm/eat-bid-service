/** @module 책임: 업체 줄 만들기를 12달 합계 port와 Drizzle 저장소에 잇는 Nest 조립만 담당한다(ADR 0157). 업체 줄을 쓰는 기능 모듈이 import한다. */
import { Module } from "@nestjs/common";

import type { FirmPeriodReader } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import { FIRM_PERIOD_READER, FirmPeriodModule } from "../../../procurement/shared/firm-period/firm-period.module";
import { ListedFirms } from "./application/listed-firms";
import { DrizzleListedFirmStore } from "./infrastructure/drizzle/drizzle-listed-firm-store";

@Module({
  imports: [FirmPeriodModule],
  providers: [{
    provide: ListedFirms,
    inject: [FIRM_PERIOD_READER],
    useFactory: (periods: FirmPeriodReader) => new ListedFirms(periods, new DrizzleListedFirmStore()),
  }],
  exports: [ListedFirms],
})
export class ListedFirmsModule {}
