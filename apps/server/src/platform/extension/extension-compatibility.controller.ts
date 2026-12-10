/** @module 책임: 확장 버전 판정 HTTP 계약을 운영 설정의 최소 버전과 연결한다. */
import { Controller, Get, Inject, Query, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  extensionV1Operations,
  type ExtensionCompatibilityQuery,
  type ExtensionCompatibilityV1Response,
} from "@eatbid/contracts";
import { ENVIRONMENT } from "../config/config.module";
import type { Environment } from "../config/environment";
import { ResponseSchema } from "../http/response-schema.interceptor";
import { StandardSchemaPipe } from "../http/standard-schema.pipe";
import { judgeExtensionCompatibility } from "./extension-compatibility";

const operation = extensionV1Operations.getExtensionCompatibility;

@Controller({
  path: operation.controllerPath,
  version: operation.version ?? VERSION_NEUTRAL,
})
export class ExtensionCompatibilityController {
  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {}

  // guard를 걸지 않는다. 로그인이 풀린 옛 확장도 막혀야 하고, 답에는 운영 설정의 버전 하나 말고 아무것도 없다.
  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ResponseSchema(operation.successResponses[200].schema)
  read(
    @Query(new StandardSchemaPipe(operation.querySchema)) query: ExtensionCompatibilityQuery,
  ): ExtensionCompatibilityV1Response {
    return judgeExtensionCompatibility(query.version, this.environment.extensionMinimumVersion);
  }
}
