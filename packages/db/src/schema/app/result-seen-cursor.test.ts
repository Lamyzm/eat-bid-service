import { describe, expect, test } from "bun:test";
import { getTableConfig } from "drizzle-orm/pg-core";

describe("결과 확인 커서 schema", () => {
  test("workspace·principal 쌍마다 한 줄이고 확인 시각과 바뀐 시각은 비지 않는다", async () => {
    const schema = await import("./index");
    const cursor = getTableConfig(schema.resultSeenCursor);

    expect(cursor.schema).toBe("app");
    expect(cursor.name).toBe("result_seen_cursor");
    expect(cursor.columns.map((column) => column.name).sort()).toEqual([
      "principal_id",
      "seen_through",
      "updated_at",
      "workspace_id",
    ]);
    expect(cursor.primaryKeys[0]!.columns.map((column) => column.name)).toEqual(["workspace_id", "principal_id"]);
    expect(cursor.columns.every((column) => column.notNull)).toBe(true);
    // 바뀐 시각은 command가 주입된 Clock으로 넣는다. DB 기본값이 있으면 그 규칙을 건너뛰는 삽입이 조용히 통과한다.
    expect(cursor.columns.find((column) => column.name === "updated_at")?.hasDefault).toBe(false);
  });

  test("membership 쌍 하나를 가리키고 구성원이 빠지면 함께 지워진다", async () => {
    const schema = await import("./index");
    const cursor = getTableConfig(schema.resultSeenCursor);

    expect(cursor.foreignKeys).toHaveLength(1);
    const reference = cursor.foreignKeys[0]!.reference();
    expect(getTableConfig(reference.foreignTable).name).toBe("workspace_membership");
    expect(reference.columns.map((column) => column.name)).toEqual(["workspace_id", "principal_id"]);
    expect(reference.foreignColumns.map((column) => column.name)).toEqual(["workspace_id", "principal_id"]);
    expect(cursor.foreignKeys[0]!.onDelete).toBe("cascade");
    expect(cursor.foreignKeys[0]!.getName()).toBe("result_seen_cursor_membership_fkey");
  });
});
