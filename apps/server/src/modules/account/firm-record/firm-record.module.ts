/** @module 책임: 투찰 기록과 그 링크 기능의 controller, use case와 Drizzle adapter를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0163). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { READ_SNAPSHOT, UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { FirmPeriodReader } from "../../procurement/shared/firm-period/application/firm-period-reader";
import { FIRM_PERIOD_READER, FirmPeriodModule } from "../../procurement/shared/firm-period/firm-period.module";
import { DrizzleFirmValueComparisonReader } from "../shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader";
import { ManageFirmRecordLink } from "./application/manage-firm-record-link";
import { ReadFirmRecord } from "./application/read-firm-record";
import { DrizzleFirmRecordLinkStore } from "./infrastructure/drizzle/drizzle-firm-record-link-store";
import { DrizzleRecordHolderReader } from "./infrastructure/drizzle/drizzle-record-holder-reader";
import { randomRecordToken } from "./infrastructure/random-record-token";
import { FirmRecordController } from "./presentation/http/firm-record.controller";
import { OperatorFirmRecordLinkController } from "./presentation/http/operator-firm-record-link.controller";

@Module({
  imports: [FirmPeriodModule],
  controllers: [FirmRecordController, OperatorFirmRecordLinkController],
  providers: [
    {
      provide: ReadFirmRecord,
      inject: [READ_SNAPSHOT, FIRM_PERIOD_READER, CLOCK],
      useFactory: (snapshot: UnitOfWork, periods: FirmPeriodReader, clock: Clock) => new ReadFirmRecord(
        snapshot, new DrizzleFirmRecordLinkStore(), periods, new DrizzleRecordHolderReader(), new DrizzleFirmValueComparisonReader(), clock,
      ),
    },
    {
      provide: ManageFirmRecordLink,
      inject: [UNIT_OF_WORK, FIRM_PERIOD_READER, CLOCK],
      useFactory: (unitOfWork: UnitOfWork, periods: FirmPeriodReader, clock: Clock) =>
        new ManageFirmRecordLink(unitOfWork, new DrizzleFirmRecordLinkStore(), periods, clock, randomRecordToken),
    },
  ],
})
export class FirmRecordModule {}
