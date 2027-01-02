/** @module 책임: 로그인 없이 여는 투찰 기록 HTTP 계약을 use case와 공개 응답으로 잇는다(ADR 0163). */
import { Controller, Get, NotFoundException, Param, ServiceUnavailableException, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { firmRecordV1Operations, type FirmRecordV1Response } from "@eatbid/contracts";

import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { FirmRecordLinkClosed, FirmRecordUnavailable } from "../../application/firm-record-failures";
import { ReadFirmRecord } from "../../application/read-firm-record";
import { toFirmRecordResponse } from "./firm-record.presenter";

const operation = firmRecordV1Operations.getFirmRecord;

@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class FirmRecordController {
  constructor(
    private readonly records: ReadFirmRecord,
    private readonly runner: EffectRunner,
  ) {}

  // guard를 걸지 않는다. 받는 사람에게 계정이 없고, 링크 값 자체가 이 업체 하나의 기록만 여는 열쇠다. 완료 로그는 경로의 꼴만 남겨 값이 적히지 않는다.
  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(@Param("token", new StandardSchemaPipe(operation.pathSchema.shape.token)) token: string): Promise<FirmRecordV1Response> {
    try {
      return toFirmRecordResponse(await this.runner.run(this.records.read(token)));
    } catch (error) {
      if (error instanceof FirmRecordLinkClosed) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof FirmRecordUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      throw error;
    }
  }
}
