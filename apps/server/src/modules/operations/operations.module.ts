/**
 * @module 책임: 수집 원장을 읽는 면(운영자 수집 관제, 고객 화면의 수집 표지·오늘 수집)의 use case와 HTTP controller를 주입 토큰에 연결하는 Nest 조립만 담당한다(c4 Operations, ADR 0092·0121).
 *
 * 고객 기능 모듈(procurement·account)과 나눈 이유는 바뀌는 까닭이 달라서다. 이 모듈은 수집기·감시 평가기가 남긴 원장의 꼴을 따라
 * 바뀐다. 고객 화면에는 원장 행을 내지 않고 서버가 판정한 수집 상태만 낸다(수집 표지).
 */
import { Module } from "@nestjs/common";
import { intakeTodayPageSize, intakeTodayRecentRows, intakeTodayRunPreviewRows, maxIntakeTodayWinners } from "@eatbid/contracts";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { COLLECTION_MONITOR_READER, INTAKE_STATUS_READER, INTAKE_TODAY_READER } from "../../platform/database/database.tokens";
import type { CollectionMonitorReader } from "./application/collection-monitor-reader";
import { ReadCollectionMonitor } from "./application/read-collection-monitor";
import { ReadIntakeOpenings } from "./application/intake-openings";
import { ReadIntakeStatus } from "./application/intake-status";
import type { IntakeStatusReader } from "./application/intake-status-reader";
import { ReadIntakeToday } from "./application/intake-today";
import type { IntakeTodayReader } from "./application/intake-today-reader";
import { NationalBoardModule } from "./national-board/national-board.module";
import { IntakeOpeningsController } from "./presentation/http/intake-openings.controller";
import { IntakeStatusController } from "./presentation/http/intake-status.controller";
import { IntakeTodayController } from "./presentation/http/intake-today.controller";
import { OperatorCollectionMonitorController } from "./presentation/http/operator-collection-monitor.controller";

@Module({
  // 기능 폴더로 지은 기능은 그 폴더의 모듈이 배선한다(ADR 0131).
  imports: [NationalBoardModule],
  controllers: [OperatorCollectionMonitorController, IntakeStatusController, IntakeTodayController, IntakeOpeningsController],
  providers: [
    {
      // 원장 읽기뿐이라 쓰기 transaction을 열지 않는다. 연결은 전역 DB 모듈 밖에 보이지 않아 reader 토큰을 받는다.
      provide: ReadCollectionMonitor,
      inject: [COLLECTION_MONITOR_READER, CLOCK],
      useFactory: (reader: CollectionMonitorReader, clock: Clock) => new ReadCollectionMonitor(reader, clock),
    },
    {
      // 수집 표지도 원장 읽기뿐이다. 판정 시각을 주입된 시계에서 받아야 시험이 문턱 앞뒤를 고정해 볼 수 있다.
      provide: ReadIntakeStatus,
      inject: [INTAKE_STATUS_READER, CLOCK],
      useFactory: (reader: IntakeStatusReader, clock: Clock) => new ReadIntakeStatus(reader, clock),
    },
    {
      // 오늘 수집의 "오늘"은 주입된 시계의 KST 날이다. 쪽 크기·회차당 줄 수는 계약 상수라 응답 schema 상한과 어긋나지 않는다.
      provide: ReadIntakeToday,
      inject: [INTAKE_TODAY_READER, CLOCK],
      useFactory: (reader: IntakeTodayReader, clock: Clock) =>
        new ReadIntakeToday(reader, clock, {
          pageSize: intakeTodayPageSize,
          perRun: intakeTodayRunPreviewRows,
          recentRows: intakeTodayRecentRows,
          winners: maxIntakeTodayWinners,
        }),
    },
    {
      // 전국 개찰 예정 수는 오늘 수집과 같은 reader(회차 요약 활성 build)를 읽는다. "오늘"은 주입된 시계의 KST 날이다(#1243).
      provide: ReadIntakeOpenings,
      inject: [INTAKE_TODAY_READER, CLOCK],
      useFactory: (reader: IntakeTodayReader, clock: Clock) => new ReadIntakeOpenings(reader, clock),
    },
  ],
})
export class OperationsModule {}
