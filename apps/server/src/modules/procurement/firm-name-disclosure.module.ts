/**
 * @module 책임: 다른 업체 이름 공개 판정과 운영자의 정정 닫기·되돌리기를 주입 토큰에 연결하는 Nest 조립만 담당한다(#681).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 이름을 보일지의 규칙은 이용권·운영자 권한·정정 요청을 따라 바뀌고, 명단·장부를
 * 읽는 규칙은 조달 모듈이 소유한다. 조달 controller는 이 모듈이 내보낸 판정을 응답 직전에 빌려 쓴다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { AUTH_TOKENS } from "../../platform/auth/auth.tokens";
import type { OperatorGrantReader } from "../../platform/auth/operator-grant-reader";
import { CLOCK } from "../../platform/clock/clock.module";
import {
  ACCOUNT_PASS_READER,
  FIRM_NAME_CLOSURE_STORE,
  READ_SNAPSHOT,
  REGISTERED_BUSINESS_READER,
} from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import type { AccountPassReader } from "../entitlement/application/account-pass-store";
import { AdministerFirmNameClosures } from "./application/administer-firm-name-closures";
import type { FirmNameClosureStore } from "./application/firm-name-closure-store";
import { DecideFirmNameDisclosure, type FirmNameClosureReader } from "./application/firm-name-disclosure";
import { OperatorFirmNameClosureController } from "./presentation/http/operator-firm-name-closure.controller";

@Module({
  controllers: [OperatorFirmNameClosureController],
  providers: [
    {
      provide: DecideFirmNameDisclosure,
      inject: [READ_SNAPSHOT, AUTH_TOKENS.operatorGrantReader, ACCOUNT_PASS_READER, REGISTERED_BUSINESS_READER, FIRM_NAME_CLOSURE_STORE, CLOCK],
      useFactory: (
        snapshot: UnitOfWork,
        grants: OperatorGrantReader,
        passes: AccountPassReader,
        businesses: RegisteredBusinessReader,
        closures: FirmNameClosureReader,
        clock: Clock,
      ) => new DecideFirmNameDisclosure(snapshot, grants, passes, businesses, closures, clock),
    },
    {
      provide: AdministerFirmNameClosures,
      inject: [FIRM_NAME_CLOSURE_STORE, CLOCK],
      useFactory: (store: FirmNameClosureStore, clock: Clock) => new AdministerFirmNameClosures(store, clock),
    },
  ],
  exports: [DecideFirmNameDisclosure],
})
export class FirmNameDisclosureModule {}
