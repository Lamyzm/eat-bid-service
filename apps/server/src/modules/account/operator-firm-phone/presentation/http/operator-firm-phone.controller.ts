/** @module 책임: 업체 전화번호 칸 읽기, 적기, 지우기, 고르기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0160). */
import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmPhoneV1Operations,
  type ChooseOperatorFirmPhoneCommand,
  type OperatorFirmPhoneEntrySeenQuery,
  type OperatorFirmPhoneHoldersV1Response,
  type OperatorFirmPhoneSourceKind,
  type OperatorFirmPhonesV1Response,
  type SaveOperatorFirmPhoneCommand,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { FirmPhoneOwnerNotFound, FirmPhonesUnavailable, type FirmPhoneFailure } from "../../application/firm-phone-failures";
import { ManageFirmPhones, type FirmPhones } from "../../application/manage-firm-phones";
import { seenEntryOf, toFirmPhoneHoldersResponse, toFirmPhonesResponse } from "./operator-firm-phone.presenter";

const read = operatorFirmPhoneV1Operations.getOperatorFirmPhones;
const holders = operatorFirmPhoneV1Operations.listOperatorFirmPhoneHolders;
const save = operatorFirmPhoneV1Operations.saveOperatorFirmPhone;
const remove = operatorFirmPhoneV1Operations.removeOperatorFirmPhone;
const choose = operatorFirmPhoneV1Operations.chooseOperatorFirmPhone;

/** 운영자 전용이다. 전화번호가 오가므로 클래스 전체에 guard를 둔다. 번호를 적은 사람은 guard가 해소한 principal이고 요청이 고를 수 없다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorFirmPhoneController {
  constructor(
    private readonly phones: ManageFirmPhones,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 400, description: read.problemResponses[400].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  readPhones(
    @Param("supplierPartyId", new StandardSchemaPipe(read.pathSchema.shape.supplierPartyId)) rawId: string,
  ): Promise<OperatorFirmPhonesV1Response> {
    return this.run(this.phones.read(BigInt(rawId)));
  }

  @Get(holders.handlerPath)
  @ApiOperation({ operationId: holders.operationId, summary: holders.summary })
  @ApiResponse({ status: 200, description: holders.successResponses[200].description })
  @ApiResponse({ status: 401, description: holders.problemResponses[401].description })
  @ApiResponse({ status: 403, description: holders.problemResponses[403].description })
  @ApiResponse({ status: 500, description: holders.problemResponses[500].description })
  @ApiResponse({ status: 503, description: holders.problemResponses[503].description })
  @ResponseSchema(holders.successResponses[200].schema)
  async listHolders(): Promise<OperatorFirmPhoneHoldersV1Response> {
    try {
      return toFirmPhoneHoldersResponse(await this.runner.run(this.phones.holders()));
    } catch (error) {
      if (error instanceof FirmPhonesUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      throw error;
    }
  }

  @Put(save.handlerPath)
  @ApiOperation({ operationId: save.operationId, summary: save.summary })
  @ApiResponse({ status: 200, description: save.successResponses[200].description })
  @ApiResponse({ status: 400, description: save.problemResponses[400].description })
  @ApiResponse({ status: 401, description: save.problemResponses[401].description })
  @ApiResponse({ status: 403, description: save.problemResponses[403].description })
  @ApiResponse({ status: 404, description: save.problemResponses[404].description })
  @ApiResponse({ status: 500, description: save.problemResponses[500].description })
  @ApiResponse({ status: 503, description: save.problemResponses[503].description })
  @ResponseSchema(save.successResponses[200].schema)
  savePhone(
    @Param("supplierPartyId", new StandardSchemaPipe(save.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(save.querySchema)) query: OperatorFirmPhoneEntrySeenQuery,
    @Body(new StandardSchemaPipe(save.bodySchema)) body: SaveOperatorFirmPhoneCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorFirmPhonesV1Response> {
    return this.run(this.phones.save({ supplierPartyId: BigInt(rawId), principalId: principal.principalId, seen: seenEntryOf(query), ...body }));
  }

  @Delete(remove.handlerPath)
  @ApiOperation({ operationId: remove.operationId, summary: remove.summary })
  @ApiResponse({ status: 200, description: remove.successResponses[200].description })
  @ApiResponse({ status: 400, description: remove.problemResponses[400].description })
  @ApiResponse({ status: 401, description: remove.problemResponses[401].description })
  @ApiResponse({ status: 403, description: remove.problemResponses[403].description })
  @ApiResponse({ status: 404, description: remove.problemResponses[404].description })
  @ApiResponse({ status: 500, description: remove.problemResponses[500].description })
  @ApiResponse({ status: 503, description: remove.problemResponses[503].description })
  @ResponseSchema(remove.successResponses[200].schema)
  removePhone(
    @Param("supplierPartyId", new StandardSchemaPipe(remove.pathSchema.shape.supplierPartyId)) rawId: string,
    @Param("source", new StandardSchemaPipe(remove.pathSchema.shape.source)) source: OperatorFirmPhoneSourceKind,
    @Query(new StandardSchemaPipe(remove.querySchema)) query: OperatorFirmPhoneEntrySeenQuery,
  ): Promise<OperatorFirmPhonesV1Response> {
    return this.run(this.phones.remove({ supplierPartyId: BigInt(rawId), source, seen: seenEntryOf(query) }));
  }

  @Put(choose.handlerPath)
  @ApiOperation({ operationId: choose.operationId, summary: choose.summary })
  @ApiResponse({ status: 200, description: choose.successResponses[200].description })
  @ApiResponse({ status: 400, description: choose.problemResponses[400].description })
  @ApiResponse({ status: 401, description: choose.problemResponses[401].description })
  @ApiResponse({ status: 403, description: choose.problemResponses[403].description })
  @ApiResponse({ status: 404, description: choose.problemResponses[404].description })
  @ApiResponse({ status: 500, description: choose.problemResponses[500].description })
  @ApiResponse({ status: 503, description: choose.problemResponses[503].description })
  @ResponseSchema(choose.successResponses[200].schema)
  choosePhone(
    @Param("supplierPartyId", new StandardSchemaPipe(choose.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(choose.querySchema)) query: OperatorFirmPhoneEntrySeenQuery,
    @Body(new StandardSchemaPipe(choose.bodySchema)) body: ChooseOperatorFirmPhoneCommand,
  ): Promise<OperatorFirmPhonesV1Response> {
    return this.run(this.phones.choose({ supplierPartyId: BigInt(rawId), source: body.source, seen: seenEntryOf(query) }));
  }

  private async run(effect: Effect.Effect<FirmPhones, FirmPhoneFailure>): Promise<OperatorFirmPhonesV1Response> {
    try {
      return toFirmPhonesResponse(await this.runner.run(effect));
    } catch (error) {
      if (error instanceof FirmPhoneOwnerNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다.
      if (error instanceof FirmPhonesUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      throw error;
    }
  }
}
