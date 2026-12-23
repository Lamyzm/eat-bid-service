/** @module 책임: 기초금액 범위(양끝 포함)를 회차 행의 기초금액 열에 거는 SQL 조각 하나를 소유한다 — 범위 셈과 같은 자리에서 경계 포함 여부를 정한다. */
import { sql, type SQL } from "drizzle-orm";

import type { BaseAmountRange } from "../../application/base-amount-range";

/** 양끝 포함이다. 기초금액을 관측하지 못한 행(null)은 걸리지 않는다 — 추측해 넣지 않는다. */
export function baseAmountWithin(column: SQL, range: BaseAmountRange): SQL {
  return sql`${column} between ${range.min.amount}::numeric and ${range.max.amount}::numeric`;
}
