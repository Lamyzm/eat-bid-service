/** @module 책임: 체험 계정 찾기와 그 계정에 사업자번호 넣기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0159 결정 7). */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorTrialAccountV1Operations,
  type AddOperatorTrialBusinessCommandInput,
  type AddOperatorTrialBusinessV1Response,
  type OperatorTrialAccountV1Response,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable, type RegisterBusinessResult } from "../../../application/account-repository";
import { NotTrialAccount, TrialAccount } from "../../application/trial-account";

const read = operatorTrialAccountV1Operations.getOperatorTrialAccount;
const add = operatorTrialAccountV1Operations.addOperatorTrialBusiness;

const ANSWER = {
  registered: "added",
  "already-registered": "already-added",
  "limit-reached": "full",
} as const satisfies Record<RegisterBusinessResult["kind"], AddOperatorTrialBusinessV1Response["kind"]>;

function translate(error: unknown): never {
  if (error instanceof NotTrialAccount) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof AccountDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
  throw error;
}

/** 운영자 전용이다. 체험 계정으로 로그인한 세션은 읽기 전용이고 운영자 권한이 없어 자기 사업장도 바꾸지 못한다. 넣은 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorTrialAccountController {
  constructor(
    private readonly trial: TrialAccount,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readTrialAccount(): Promise<OperatorTrialAccountV1Response> {
    const workspaceId = await this.run(this.trial.find());
    return { workspaceId: workspaceId?.toString() ?? null };
  }

  @Post(add.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: add.operationId, summary: add.summary })
  @ApiResponse({ status: 200, description: add.successResponses[200].description })
  @ApiResponse({ status: 400, description: add.problemResponses[400].description })
  @ApiResponse({ status: 401, description: add.problemResponses[401].description })
  @ApiResponse({ status: 403, description: add.problemResponses[403].description })
  @ApiResponse({ status: 404, description: add.problemResponses[404].description })
  @ApiResponse({ status: 500, description: add.problemResponses[500].description })
  @ApiResponse({ status: 503, description: add.problemResponses[503].description })
  @ResponseSchema(add.successResponses[200].schema)
  async addTrialBusiness(
    @Param("workspaceId", new StandardSchemaPipe(add.pathSchema.shape.workspaceId)) workspaceId: string,
    @Body(new StandardSchemaPipe(add.bodySchema)) { businessNumber }: AddOperatorTrialBusinessCommandInput,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<AddOperatorTrialBusinessV1Response> {
    const kind = await this.run(this.trial.addBusiness({
      workspaceId: BigInt(workspaceId),
      businessNumber,
      actorPrincipalId: principal.principalId,
    }));
    return { kind: ANSWER[kind] };
  }

  private async run<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      return translate(error);
    }
  }
}
