/** @module 책임: 관측 행 개수와 평균 낙찰 수처럼 통화·비율 단위가 없는 wire 수 atom을 소유한다. */
import { z } from "zod";

// 개수는 wire에서 JSON 정수다. 비율·금액과 달리 단위 봉투가 없으므로 이름으로 목적을 드러낸다.
export const nonNegativeCountSchema = z.number().int().nonnegative().max(2_147_483_647).meta({
  id: "NonNegativeCount",
  description: "Count of observed rows; JSON integer within PostgreSQL integer range.",
});

/**
 * 참여 업체 평균처럼 소수 첫째 자리로 적는 낙찰 수다. 서버가 반올림하지 않은 합에서 한 번만 반올림한다. 화면이 다시 반올림하거나 이 글끼리 더하면 다른
 * 화면의 같은 수와 달라진다.
 */
export const averageAwardCountTextSchema = z.string()
  .max(9)
  .regex(/^(?:0|[1-9][0-9]{0,6})\.[0-9]$/)
  .meta({
    id: "AverageAwardCountText",
    description: "Expected award count rounded once by the server to exactly one fractional digit.",
  });
