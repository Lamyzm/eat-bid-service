/** @module 책임: 업체 값 비교 기능의 controller, use case와 Drizzle reader를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0162). */
import { Module } from "@nestjs/common";

import { READ_SNAPSHOT } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { DrizzleFirmValueComparisonReader } from "../shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader";
import { ReadFirmValueComparison } from "./application/read-firm-value-comparison";
import { OperatorFirmValueComparisonController } from "./presentation/http/operator-firm-value-comparison.controller";

@Module({
  controllers: [OperatorFirmValueComparisonController],
  providers: [{
    provide: ReadFirmValueComparison,
    inject: [READ_SNAPSHOT],
    useFactory: (snapshot: UnitOfWork) => new ReadFirmValueComparison(snapshot, new DrizzleFirmValueComparisonReader()),
  }],
})
export class OperatorFirmValueComparisonModule {}
