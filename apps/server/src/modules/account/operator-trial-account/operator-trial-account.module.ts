/** @module 책임: 운영자 체험 계정 기능의 controller, use case와 Drizzle 읽기를 주입 토큰에 연결하는 Nest 조립만 담당한다(ADR 0159). */
import { Module } from "@nestjs/common";

import { ACCOUNT_REPOSITORY, READ_SNAPSHOT } from "../../../platform/database/database.tokens";
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { AccountRepository } from "../application/account-repository";
import { TrialAccount } from "./application/trial-account";
import { DrizzleTrialAccountReader } from "./infrastructure/drizzle/drizzle-trial-account-reader";
import { OperatorTrialAccountController } from "./presentation/http/operator-trial-account.controller";

@Module({
  controllers: [OperatorTrialAccountController],
  providers: [
    {
      provide: TrialAccount,
      inject: [READ_SNAPSHOT, ACCOUNT_REPOSITORY],
      useFactory: (snapshot: UnitOfWork, repository: AccountRepository) => new TrialAccount(snapshot, new DrizzleTrialAccountReader(), repository),
    },
  ],
})
export class OperatorTrialAccountModule {}
