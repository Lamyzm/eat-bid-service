import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

import { operatorFirmListRuleChange } from "./operator-firm-list-rules";

describe("업체 목록 기준 이력 표 스키마", () => {
  test("모든 기준 열이 비어 있을 수 없고 기본값을 갖지 않는다", () => {
    const columns = getTableConfig(operatorFirmListRuleChange).columns.filter((column) => !column.primary);

    expect(columns.every((column) => column.notNull)).toBe(true);
    // 저장소가 공개라 기준 숫자는 DB에만 있다. 기본값을 두면 그 숫자가 코드에 적힌다.
    expect(columns.filter((column) => column.hasDefault).map((column) => column.name)).toEqual([]);
  });

  test("누가 바꿨는지를 운영자 principal로 남긴다", () => {
    const [key] = getTableConfig(operatorFirmListRuleChange).foreignKeys;

    expect(key?.reference().columns.map((column) => column.name)).toEqual(["changed_by_principal_id"]);
  });
});
