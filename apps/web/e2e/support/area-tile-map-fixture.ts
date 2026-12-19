/**
 * @module 책임: 공고 지도 칸 지도 operation(`getAreaTileMap`)을 재현하는 브라우저 검증 전용 fixture 응답기다. 칸 배치와 숫자는 화면 시험
 * 표본(`map/__fixtures__/notice-map.ts`)을 쓰고, 지역 id는 심화 분석 fixture와 같아 내 지역 표시·낙찰 업체 표가 함께 뜬다.
 */
import {
  areaTileMapV1Operations,
  areaTileMapV1ResponseSchema
} from '@eatbid/contracts/api/v1/analysis';

import { tileMapResponse } from '../../src/app/(workspace)/map/__fixtures__/notice-map';

export function areaTileMapFixtureResponse(request: Request): Response | undefined {
  if (new URL(request.url).pathname !== areaTileMapV1Operations.getAreaTileMap.openApiPath)
    return undefined;
  return Response.json(areaTileMapV1ResponseSchema.parse(tileMapResponse));
}
