/**
 * @module 책임: 확장이 보낸 eaT 관측을 남기는 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(#272).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 eaT 화면에서 무엇을 읽어 오는지(확장)의 수명을 따르고, 값 고르기·장부와
 * 함께 바뀌지 않는다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import {
  BUSINESS_EAT_OBSERVATION_STORE,
  OPEN_AUCTION_READER,
  READ_SNAPSHOT,
  REGISTERED_BUSINESS_READER,
} from "../../platform/database/database.tokens";
import type { UnitOfWork } from "../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../account/application/registered-business-reader";
import type { BusinessEatObservationStore } from "./application/business-eat-observation-store";
import type { OpenAuctionReader } from "./application/open-auction-reader";
import { RecordBusinessEatObservation } from "./application/record-business-eat-observation";
import { BusinessEatObservationController } from "./presentation/http/business-eat-observation.controller";

@Module({
  controllers: [BusinessEatObservationController],
  providers: [
    {
      provide: RecordBusinessEatObservation,
      inject: [READ_SNAPSHOT, REGISTERED_BUSINESS_READER, OPEN_AUCTION_READER, BUSINESS_EAT_OBSERVATION_STORE, CLOCK],
      useFactory: (
        snapshot: UnitOfWork,
        businesses: RegisteredBusinessReader,
        auctions: OpenAuctionReader,
        store: BusinessEatObservationStore,
        clock: Clock,
      ) => new RecordBusinessEatObservation(snapshot, businesses, auctions, store, clock),
    },
  ],
})
export class BusinessEatObservationModule {}
