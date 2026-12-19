/** @module 책임: 코드 값을 같은 크기 칸 지도에 놓는 검토된 표시 배치(배치 이름·행·열)를 저장한다. */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, primaryKey, smallint, unique, varchar } from "drizzle-orm/pg-core";

import { coreSchema } from "../namespaces.js";
import { codeValue } from "./codes.js";

// 칸 배치를 `code_value_coordinate`에 넣지 않는 이유: 행·열은 지리 좌표가 아니라 사람이 고른 화면 배치다. 좌표 표는
// CRS·근거 관측을 요구하는 관측 사실이라 배치가 거기 앉으면 관측과 해석이 섞인다(ADR 0106 결정 3, AGENTS 3).
// web 상수로 두지 않는 이유: 지역 목록을 web이 다시 선언하면 지역 선언이 둘이 된다(PDR-0001).
// 행은 검토된 선언 seed(`seeds/area-tiles.ts`)만 쓴다. 선언이 정본이라 근거·검토 상태 열을 따로 두지 않는다 — 검토는 그 선언의
// 코드 리뷰이고, 열을 두면 아무도 쓰지 않는 상태 값이 생긴다(ADR 0127).
export const codeValueTile = coreSchema.table(
  "code_value_tile",
  {
    layout: varchar("layout", { length: 64 }).notNull(),
    codeValueId: bigint("code_value_id", { mode: "bigint" }).notNull(),
    tileRow: smallint("tile_row").notNull(),
    tileColumn: smallint("tile_column").notNull(),
  },
  (table) => [
    // 한 배치 안에서 한 코드는 칸 하나다. 두 칸이면 같은 지역 숫자가 지도에 두 번 그려진다.
    primaryKey({ name: "code_value_tile_pkey", columns: [table.layout, table.codeValueId] }),
    foreignKey({
      name: "code_value_tile_code_value_fkey",
      columns: [table.codeValueId],
      foreignColumns: [codeValue.codeValueId],
    }),
    // 한 칸에 두 코드가 앉으면 화면이 어느 쪽을 그릴지 정렬 순서로 고르게 된다.
    unique("code_value_tile_layout_position_key").on(table.layout, table.tileRow, table.tileColumn),
    // 공개 계약 `AREA_TILE_GRID_MAX`(16)와 같은 범위다. 넘으면 응답 검증이 깨지므로 저장에서 먼저 막는다.
    check("code_value_tile_position_range", sql`${table.tileRow} between 0 and 15 and ${table.tileColumn} between 0 and 15`),
    // 배치 이름은 자유 문자열이 아니다. 전국 시도 칸 하나와 시도(참가제한지역 `전체` 코드)마다 시군구 칸뿐이고, 다른 체계의
    // 배치가 생기면 그때 꼴을 넓힌다(AGENTS 6 — 체계마다 배치가 따로다).
    check("code_value_tile_layout_shape", sql`${table.layout} ~ '^eligibility-(sido|sigungu:[0-9]{2}000)$'`),
  ],
);
