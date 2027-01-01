import { describe, expect, test } from "bun:test";
import { NotFoundException } from "@nestjs/common";
import { organizationDetailV1Operations } from "@eatbid/contracts";
import { Effect } from "effect";

import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { organizationId } from "../../../domain/organization-id";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import type { ListOrganizationRounds, ListOrganizationRoundsInput } from "../../application/list-organization-rounds";
import { OrganizationRoundsController } from "./organization-rounds.controller";

/** use case가 받은 입력을 돌려준다. use case는 거절하므로 응답을 만드는 데까지 가지 않는다. */
async function askedWith(query: Record<string, string>): Promise<ListOrganizationRoundsInput> {
  const asked: ListOrganizationRoundsInput[] = [];
  const refusing = {
    execute: (input: ListOrganizationRoundsInput) => {
      asked.push(input);
      return Effect.fail(new OrganizationNotFound(organizationId(41n)));
    },
  } as unknown as ListOrganizationRounds;
  const controller = new OrganizationRoundsController(refusing, new EffectRunner());
  const parsed = organizationDetailV1Operations.listOrganizationRounds.querySchema.parse(query);
  await expect(controller.list("41", parsed)).rejects.toBeInstanceOf(NotFoundException);
  return asked[0]!;
}

describe("학교 지난 회차 HTTP 경계(#1610)", () => {
  // 연결이 끊기면 오래된 공고의 지난 낙찰이 조용히 비고, 화면은 그 학교에 회차가 없는 것으로 읽는다.
  test("앞뒤를 볼 시각과 앞까지만 볼 시각을 저마다의 칸으로 넘기고, 보내지 않은 쪽은 비운다", async () => {
    const instant = "2023-05-10T02:00:00Z";
    const around = await askedWith({ around: instant });
    expect([around.around?.toString(), around.before]).toEqual([instant, null]);
    const before = await askedWith({ before: instant });
    expect([before.around, before.before?.toString()]).toEqual([null, instant]);
    expect(await askedWith({})).toMatchObject({ months: 24, around: null, before: null, pointsLimit: 0 });
  });
});
