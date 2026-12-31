import { describe, expect, test } from "bun:test";

import { createManagedDatabase } from "./managed-database";

// 아무도 듣지 않는 포트라 연결이 거부된다. docker 없이 DB가 끊긴 상황을 만든다.
const refusedDatabaseUrl = "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test";

describe("연결 풀 종료", () => {
  test("DB가 연결을 거부하는 동안 닫아도 정한 시간 안에 끝난다", async () => {
    const managed = createManagedDatabase(refusedDatabaseUrl);
    // 요청 하나가 질의를 여럿 보내고 첫 실패로 답한 뒤와 같다. 나머지 질의의 연결은 아직 시도 중이다.
    const leftover = [1, 2, 3].map(() => managed.client`select 1`.then(() => "성공", () => "실패"));
    // postgres.js의 질의는 다음 tick에 출발하므로 연결을 시도하기 시작한 뒤에 닫는다.
    await Bun.sleep(0);

    await managed.onApplicationShutdown();

    expect(await Promise.all(leftover)).toEqual(["실패", "실패", "실패"]);
  }, 10_000);

  test("남은 질의가 없으면 상한을 기다리지 않고 바로 닫는다", async () => {
    const managed = createManagedDatabase(refusedDatabaseUrl);
    const startedAt = performance.now();
    await managed.onApplicationShutdown();
    expect(performance.now() - startedAt).toBeLessThan(1_000);
  });
});
