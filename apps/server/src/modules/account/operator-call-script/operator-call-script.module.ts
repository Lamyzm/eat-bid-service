/** @module 책임: 통화하면서 보는 글 기능의 controller와 use case를 Drizzle 저장소에 잇는 Nest 조립만 담당한다(ADR 0158). */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../../platform/clock/clock.module";
import { UNIT_OF_WORK } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { CallScripts } from "./application/call-script";
import { DrizzleCallScriptStore } from "./infrastructure/drizzle/drizzle-call-script-store";
import { OperatorCallScriptController } from "./presentation/http/operator-call-script.controller";

@Module({
  controllers: [OperatorCallScriptController],
  providers: [{
    provide: CallScripts,
    inject: [UNIT_OF_WORK, CLOCK],
    useFactory: (unitOfWork: UnitOfWork, clock: Clock) => new CallScripts(unitOfWork, new DrizzleCallScriptStore(), clock),
  }],
})
export class OperatorCallScriptModule {}
