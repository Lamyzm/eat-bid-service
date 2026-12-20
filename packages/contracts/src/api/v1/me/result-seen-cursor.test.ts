import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import {
  markMyResultsSeenCommandSchema,
  myResultSeenCursorV1Operations,
  myResultSeenCursorV1ResponseSchema,
} from "./result-seen-cursor.operations";

const mark = myResultSeenCursorV1Operations.markMyResultsSeen;

describe("결과 확인 커서 operation 계약", () => {
  test("공개 registry가 확인 command를 한 번만 갖고 write 등급으로 선언한다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "markMyResultsSeen");
    expect(found.length).toBe(1);
    expect(found[0]?.implementationOwner).toBe("server");
    expect(operationBudgets.markMyResultsSeen?.tier).toBe("write");
  });

  test("me 자원 아래 POST 한 경로로 커서를 옮긴다", () => {
    expect(mark.openApiPath).toBe("/api/v1/me/result-seen-cursor");
    expect(mark.method).toBe("post");
  });

  test("요청은 canonical UTC 시각 하나만 받고 사람·workspace를 고를 자리가 없다", () => {
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T03:21:00Z" }).success).toBe(true);
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T03:21:00.123456Z" }).success).toBe(true);
    // 시간대 없는 시각은 KST인지 UTC인지 읽는 쪽이 다르게 본다.
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T12:21:00" }).success).toBe(false);
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T12:21:00+09:00" }).success).toBe(false);
    expect(markMyResultsSeenCommandSchema.safeParse({}).success).toBe(false);
    // 다른 사람·다른 workspace를 지정하려는 본문은 계약에서 거절한다.
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T03:21:00Z", principalId: "2" }).success)
      .toBe(false);
    expect(markMyResultsSeenCommandSchema.safeParse({ seenThrough: "2026-12-20T03:21:00Z", workspaceId: "9" }).success)
      .toBe(false);
  });

  test("응답은 저장된 커서 시각 하나다", () => {
    expect(myResultSeenCursorV1ResponseSchema.safeParse({ seenThrough: "2026-12-20T03:21:00Z" }).success).toBe(true);
    expect(myResultSeenCursorV1ResponseSchema.safeParse({ seenThrough: null }).success).toBe(false);
    expect(myResultSeenCursorV1ResponseSchema.safeParse({ seenThrough: "2026-12-20T03:21:00Z", updatedAt: "2026-12-20T03:21:00Z" }).success)
      .toBe(false);
  });

  test("owner 권한 부족 없이 본문·인증·Origin·의존성 실패를 상태로 선언한다", () => {
    expect(Object.keys(mark.problemResponses).sort()).toEqual(["400", "401", "403", "500", "503"]);
    expect(Object.keys(mark.successResponses)).toEqual(["200"]);
  });
});
