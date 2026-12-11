/**
 * @module 책임: 머리 검색 use case와 HTTP controller를 주입 토큰에 연결하고, 검색 port를 프로세스 안 재사용 장식자로 감싸는 Nest 조립만
 * 담당한다(#321).
 *
 * 조달 모듈 조립과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 탐색 흐름(PDR-0028)을 따라 종류(업체 등)가 늘어나고, 공고·분석 조회의
 * 조립과 함께 바뀌지 않는다.
 */
import { Module } from "@nestjs/common";
import type { Clock } from "@eatbid/domain";

import { CLOCK } from "../../platform/clock/clock.module";
import { DIRECTORY_READER, ELIGIBILITY_AREA_READER } from "../../platform/database/database.tokens";
import type { DirectoryReader } from "./application/directory-reader";
import type { EligibilityAreaReader } from "./application/eligibility-area-reader";
import { SearchDirectory } from "./application/search-directory";
import { CachedDirectoryReader } from "./infrastructure/caching/cached-directory-reader";
import { DirectoryController } from "./presentation/http/directory.controller";

@Module({
  controllers: [DirectoryController],
  providers: [
    {
      provide: SearchDirectory,
      inject: [DIRECTORY_READER, ELIGIBILITY_AREA_READER, CLOCK],
      // 장식자는 provider 하나 안에서만 만든다. 재사용이 pod 하나의 수명 동안 한 벌로 유지된다(ADR 0113 결정 3).
      useFactory: (reader: DirectoryReader, areas: EligibilityAreaReader, clock: Clock) =>
        new SearchDirectory(new CachedDirectoryReader(reader, clock), areas, clock),
    },
  ],
})
export class DirectoryModule {}
