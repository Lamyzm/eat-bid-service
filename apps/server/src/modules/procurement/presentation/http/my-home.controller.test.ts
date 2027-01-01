import { describe, expect, test } from "bun:test";
import { ForbiddenException } from "@nestjs/common";
import { Effect } from "effect";
import type { MyHomeQuery } from "@eatbid/contracts";

import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { GetMyHome } from "../../application/get-my-home";
import { MyHomeController } from "./my-home.controller";

const principal = { principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } };

/** use case가 받은 입력을 돌려준다. use case는 거절하므로 응답을 만드는 데까지 가지 않는다. */
async function askedWith(query: MyHomeQuery): Promise<Parameters<GetMyHome["execute"]>[0]> {
  const asked: Parameters<GetMyHome["execute"]>[0][] = [];
  const refusing = {
    execute: (input: Parameters<GetMyHome["execute"]>[0]) => {
      asked.push(input);
      return Effect.fail(new RegisteredBusinessForbidden());
    },
  } as unknown as GetMyHome;
  const controller = new MyHomeController(refusing, new EffectRunner());
  await expect(controller.home(principal, query, new AbortController().signal)).rejects.toBeInstanceOf(ForbiddenException);
  return asked[0]!;
}

describe("홈 집계 HTTP 경계", () => {
  // 연결이 끊기면 응답에서 그 칸만 조용히 빠지고, 화면은 오늘 마감한 내 공고가 없는 것으로 읽는다.
  test("query로 더 물은 것만 use case에 넘긴다", async () => {
    expect(await askedWith({})).toEqual({
      workspaceId: 7n,
      principalId: 11n,
      businessIds: null,
      includeRegion: false,
      includeClosingToday: false,
    });
    expect(await askedWith({ include: ["closing-today"] })).toMatchObject({ includeRegion: false, includeClosingToday: true });
    expect(await askedWith({ include: ["region"] })).toMatchObject({ includeRegion: true, includeClosingToday: false });
  });

  test("고른 사업장은 겹친 번호를 한 번으로 접어 넘긴다", async () => {
    expect((await askedWith({ businessId: ["3", "4", "3"] })).businessIds).toEqual([3n, 4n]);
  });
});
