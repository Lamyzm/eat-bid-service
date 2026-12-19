import { describe, expect, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

import {
  declaredAreaTiles,
  ELIGIBILITY_SIDO_LAYOUT,
  eligibilitySidoTiles,
  eligibilitySigunguLayout,
  eligibilitySigunguTiles,
  seedAreaTiles,
} from "./area-tiles";

/**
 * 시도마다 시군구 코드 수다. 운영 DB의 참가제한지역 코드 목록(2026-12-19 실측, 250코드 중 시도 `전체` 18개를 뺀 232개)에서 셌다. 옛·이중
 * 코드(대구 군위·경북 군위, 충남 세종·세종 세종, 인천 옛 남구와 신설 네 구)를 모두 센 수다. 선언이 이 수보다 적으면 코드가 지도에서 빠진 것이다.
 */
const expectedSigunguCount: Readonly<Record<string, number>> = {
  "01000": 25, "02000": 16, "03000": 9, "04000": 11, "06000": 5, "07000": 5, "08000": 31, "09000": 18,
  "10000": 11, "11000": 16, "12000": 14, "14000": 23, "15000": 18, "16000": 2, "17000": 1, "18000": 27,
};

const dialect = new PgDialect();

describe("공고 지도 칸 배치 선언", () => {
  test("모든 배치에서 칸이 겹치지 않고 코드가 한 번씩이며 행·열이 0~15 안이다", () => {
    const byLayout = Map.groupBy(declaredAreaTiles(), (row) => row.layout);
    for (const [layout, rows] of byLayout) {
      expect({ layout, positions: new Set(rows.map((row) => `${row.row},${row.column}`)).size }).toEqual({ layout, positions: rows.length });
      expect({ layout, codes: new Set(rows.map((row) => row.code)).size }).toEqual({ layout, codes: rows.length });
      for (const row of rows) {
        expect(Number.isInteger(row.row) && row.row >= 0 && row.row <= 15).toBe(true);
        expect(Number.isInteger(row.column) && row.column >= 0 && row.column <= 15).toBe(true);
      }
    }
  });

  test("시군구 칸 지도는 가로 8칸 안이고 모든 코드가 그 시도 접두사를 가진 시군구 코드다", () => {
    for (const [sido, tiles] of Object.entries(eligibilitySigunguTiles)) {
      expect(sido).toMatch(/^[0-9]{2}000$/);
      for (const [code, , column] of tiles) {
        expect({ code, sido: code.slice(0, 2) }).toEqual({ code, sido: sido.slice(0, 2) });
        expect(code).toMatch(/^[0-9]{5}$/);
        expect(code.endsWith("000")).toBe(false);
        expect(column).toBeLessThan(8);
      }
    }
  });

  test("시도마다 운영에서 본 시군구 코드를 빠짐없이 놓는다", () => {
    const declared = Object.fromEntries(Object.entries(eligibilitySigunguTiles).map(([sido, tiles]) => [sido, tiles.length]));
    expect(declared).toEqual(expectedSigunguCount);
  });

  test("전국 시도 칸은 시군구 칸 지도가 있는 열여섯 시도의 전체 코드이고 옛 광주·전남 전체 코드는 칸이 없다", () => {
    const sidoCodes = eligibilitySidoTiles.map(([code]) => code);
    expect(new Set(sidoCodes)).toEqual(new Set(Object.keys(eligibilitySigunguTiles)));
    expect(sidoCodes).not.toContain("05000");
    expect(sidoCodes).not.toContain("13000");
  });

  test("seed는 한 transaction에서 선언과 다른 줄을 먼저 지우고 빠진 줄을 넣으며 참가제한지역 체계 코드만 고른다", async () => {
    const statements: Array<{ sql: string; params: unknown[] }> = [];
    let transactions = 0;
    await seedAreaTiles({
      transaction: async (run) => {
        transactions += 1;
        return run({
          execute: async (query) => {
            const built = dialect.sqlToQuery(query as unknown as SQL);
            statements.push({ sql: built.sql, params: built.params });
          },
        });
      },
    });

    expect(transactions).toBe(1);
    expect(statements).toHaveLength(2);
    expect(statements[0]!.sql).toContain("delete from core.code_value_tile");
    expect(statements[1]!.sql).toContain("insert into core.code_value_tile");
    expect(statements[1]!.sql).toContain("on conflict (layout, code_value_id) do nothing");
    for (const statement of statements) {
      expect(statement.params).toContain("eat:eligibility-area");
      const [layouts, codes] = statement.params as [string[], string[]];
      expect(layouts).toHaveLength(declaredAreaTiles().length);
      expect(layouts).toContain(ELIGIBILITY_SIDO_LAYOUT);
      expect(layouts).toContain(eligibilitySigunguLayout("15000"));
      expect(codes).toContain("15653");
    }
  });
});
