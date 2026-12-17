/**
 * @module 책임: 운영 할 일 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0094 결정 1, #701).
 */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { operatorTaskV1Operations, type OperatorTaskListQuery, type OperatorTaskListV1Response } from "@eatbid/contracts";

import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import { ListOperatorTasks } from "../../application/list-operator-tasks";
import { toOperatorTaskListResponse } from "./operator-task.presenter";

const list = operatorTaskV1Operations.listOperatorTasks;

/** 운영자 전용이다(ADR 0089 결정 9). 할 일 줄에 고객 이름과 연락 시각이 실리므로 클래스 전체에 guard를 둔다. */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorTaskController {
  constructor(
    private readonly tasks: ListOperatorTasks,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 400, description: list.problemResponses[400].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listTasks(@Query(new StandardSchemaPipe(list.querySchema)) query: OperatorTaskListQuery): Promise<OperatorTaskListV1Response> {
    try {
      return toOperatorTaskListResponse(await this.runner.run(this.tasks.list({
        kind: query.kind ?? null,
        page: query.page,
        includeShared: query.include === "shared",
      })));
    } catch (error) {
      if (error instanceof AccountDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
