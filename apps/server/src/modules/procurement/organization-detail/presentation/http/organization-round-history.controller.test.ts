import { describe, expect, test } from "bun:test";
import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { organizationDetailV1Operations } from "@eatbid/contracts";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import { organizationId } from "../../../domain/organization-id";
import type { ListMyOrganizationBids, ListMyOrganizationBidsInput } from "../../application/list-my-organization-bids";
import type { ListOrganizationRoundHistory, ListOrganizationRoundHistoryInput } from "../../application/list-organization-round-history";
import { MyOrganizationBidsController } from "./my-organization-bids.controller";
import { OrganizationRoundHistoryController } from "./organization-round-history.controller";

const missing = () => new OrganizationNotFound(organizationId(41n));
const principal = { workspace: { workspaceId: 7n } } as unknown as ResolvedPrincipal;
const querySchema = organizationDetailV1Operations.listOrganizationRoundHistory.querySchema;

describe("학교의 처음 회차부터 지금까지 HTTP 경계(#1612)", () => {
  test("품목 거름을 use case의 거름으로 넘기고, 보내지 않으면 모든 회차를 묻는다", async () => {
    const asked: ListOrganizationRoundHistoryInput[] = [];
    const refusing = {
      execute: (input: ListOrganizationRoundHistoryInput) => {
        asked.push(input);
        return Effect.fail(missing());
      },
    } as unknown as ListOrganizationRoundHistory;
    const controller = new OrganizationRoundHistoryController(refusing, new EffectRunner());
    for (const query of [{}, { items: "육류" }]) await expect(controller.list("41", querySchema.parse(query))).rejects.toBeInstanceOf(NotFoundException);
    expect(asked).toMatchObject([{ organizationId: 41n, itemFilter: { kind: "all" } }, { organizationId: 41n, itemFilter: { kind: "atoms", atoms: ["육류"] } }]);
  });

  test("내가 넣은 값은 주소가 아니라 로그인한 계정의 워크스페이스로 묻는다", async () => {
    const asked: ListMyOrganizationBidsInput[] = [];
    const refusing = {
      execute: (input: ListMyOrganizationBidsInput) => {
        asked.push(input);
        return Effect.fail(missing());
      },
    } as unknown as ListMyOrganizationBids;
    await expect(new MyOrganizationBidsController(refusing, new EffectRunner()).list(principal, "41")).rejects.toBeInstanceOf(NotFoundException);
    expect(asked).toEqual([{ workspaceId: 7n, organizationId: 41n }]);
  });

  test("데이터베이스를 읽지 못하면 두 조회 모두 빈 목록이 아니라 503이다", async () => {
    const down = { execute: () => Effect.fail(new ProcurementDependencyUnavailable(new Error("연결 끊김"))) };
    const runner = new EffectRunner();
    await expect(new OrganizationRoundHistoryController(down as unknown as ListOrganizationRoundHistory, runner).list("41", {})).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new MyOrganizationBidsController(down as unknown as ListMyOrganizationBids, runner).list(principal, "41")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
