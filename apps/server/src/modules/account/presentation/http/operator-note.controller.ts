/**
 * @module 책임: 운영자 연락 기록(고객·업체 판 읽기·남기기, 숨기기, 고객 목록 기록 조각) HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0094 결정 2·3, #695).
 */
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  maxOperatorNoteMatches,
  operatorNoteV1Operations,
  type AddOperatorNoteCommand,
  type OperatorCustomerNoteMatchesV1Response,
  type OperatorCustomerNoteMatchQuery,
  type OperatorNoteBoardV1Response,
} from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import { BrowseOperatorCustomers } from "../../application/browse-operator-customers";
import {
  OperatorFirmDeclinedFollowUp,
  OperatorFollowUpChoiceRequired,
  OperatorNoteRequestConflict,
  OperatorNoteTargetNotFound,
  OperatorNotes,
  type OperatorFollowUpChoiceRecord,
  type OperatorNoteBoardView,
  type OperatorNoteTarget,
} from "../../application/operator-notes";
import { toOperatorCustomerNoteMatchesResponse, toOperatorNoteBoardResponse } from "./operator-note.presenter";

const listCustomer = operatorNoteV1Operations.listOperatorCustomerNotes;
const addCustomer = operatorNoteV1Operations.addOperatorCustomerNote;
const listFirm = operatorNoteV1Operations.listOperatorFirmNotes;
const addFirm = operatorNoteV1Operations.addOperatorFirmNote;
const retract = operatorNoteV1Operations.retractOperatorNote;
const matches = operatorNoteV1Operations.listOperatorCustomerNoteMatches;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function followUpOf(wire: AddOperatorNoteCommand["followUp"]): OperatorFollowUpChoiceRecord {
  return wire.kind === "set" ? { kind: "set", on: Temporal.PlainDate.from(wire.on) } : wire;
}

function translate(error: unknown): never {
  if (error instanceof OperatorNoteTargetNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  // 날 고르기는 본문이 지금 상태와 맞지 않는 것이라 형식 오류와 같은 400으로 둔다(spec §2). 화면은 이 경우를 칸 아래 문장으로 미리 막는다.
  if (error instanceof OperatorFollowUpChoiceRequired) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  // 영업 안 함이 켜진 업체에 새 날을 고른 것도 본문이 지금 상태와 맞지 않는 400이다. 화면은 켜진 동안 날 칸을 닫는다.
  if (error instanceof OperatorFirmDeclinedFollowUp) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof OperatorNoteRequestConflict) throw new ConflictException({ code: "CONFLICT" });
  if (error instanceof AccountDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다(ADR 0089 결정 9). 연락 기록 글은 운영자 화면에만 보이므로 클래스 전체에 guard를 둔다. */
@UseGuards(OperatorGuard)
@Controller({ path: listCustomer.controllerPath, version: listCustomer.version ?? VERSION_NEUTRAL })
export class OperatorNoteController {
  constructor(
    private readonly notes: OperatorNotes,
    private readonly browse: BrowseOperatorCustomers,
    private readonly runner: EffectRunner,
  ) {}

  private async board(work: () => Effect.Effect<OperatorNoteBoardView, unknown>): Promise<OperatorNoteBoardV1Response> {
    try {
      return toOperatorNoteBoardResponse(await this.runner.run(work()));
    } catch (error) {
      return translate(error);
    }
  }

  private add(target: OperatorNoteTarget, body: AddOperatorNoteCommand, principal: ResolvedPrincipal): Promise<OperatorNoteBoardV1Response> {
    // 처리자는 세션의 principal이다. 누가 남겼는지를 요청이 고를 수 없다.
    return this.board(() => this.notes.add({
      target,
      requestId: body.requestId,
      channel: body.channel,
      body: body.body,
      followUp: followUpOf(body.followUp),
      actorPrincipalId: principal.principalId,
    }));
  }

  @Get(listCustomer.handlerPath)
  @ApiOperation({ operationId: listCustomer.operationId, summary: listCustomer.summary })
  @ApiResponse({ status: 200, description: listCustomer.successResponses[200].description })
  @ApiResponse({ status: 400, description: listCustomer.problemResponses[400].description })
  @ApiResponse({ status: 401, description: listCustomer.problemResponses[401].description })
  @ApiResponse({ status: 403, description: listCustomer.problemResponses[403].description })
  @ApiResponse({ status: 404, description: listCustomer.problemResponses[404].description })
  @ApiResponse({ status: 500, description: listCustomer.problemResponses[500].description })
  @ApiResponse({ status: 503, description: listCustomer.problemResponses[503].description })
  @ResponseSchema(listCustomer.successResponses[200].schema)
  listCustomerNotes(
    @Param("workspaceId", new StandardSchemaPipe(listCustomer.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorNoteBoardV1Response> {
    return this.board(() => this.notes.read({ kind: "customer", workspaceId: identifier(rawId) }));
  }

  @Post(addCustomer.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: addCustomer.operationId, summary: addCustomer.summary })
  @ApiResponse({ status: 200, description: addCustomer.successResponses[200].description })
  @ApiResponse({ status: 400, description: addCustomer.problemResponses[400].description })
  @ApiResponse({ status: 401, description: addCustomer.problemResponses[401].description })
  @ApiResponse({ status: 403, description: addCustomer.problemResponses[403].description })
  @ApiResponse({ status: 404, description: addCustomer.problemResponses[404].description })
  @ApiResponse({ status: 409, description: addCustomer.problemResponses[409].description })
  @ApiResponse({ status: 500, description: addCustomer.problemResponses[500].description })
  @ApiResponse({ status: 503, description: addCustomer.problemResponses[503].description })
  @ResponseSchema(addCustomer.successResponses[200].schema)
  addCustomerNote(
    @Param("workspaceId", new StandardSchemaPipe(addCustomer.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(addCustomer.bodySchema)) body: AddOperatorNoteCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorNoteBoardV1Response> {
    return this.add({ kind: "customer", workspaceId: identifier(rawId) }, body, principal);
  }

  @Get(listFirm.handlerPath)
  @ApiOperation({ operationId: listFirm.operationId, summary: listFirm.summary })
  @ApiResponse({ status: 200, description: listFirm.successResponses[200].description })
  @ApiResponse({ status: 400, description: listFirm.problemResponses[400].description })
  @ApiResponse({ status: 401, description: listFirm.problemResponses[401].description })
  @ApiResponse({ status: 403, description: listFirm.problemResponses[403].description })
  @ApiResponse({ status: 404, description: listFirm.problemResponses[404].description })
  @ApiResponse({ status: 500, description: listFirm.problemResponses[500].description })
  @ApiResponse({ status: 503, description: listFirm.problemResponses[503].description })
  @ResponseSchema(listFirm.successResponses[200].schema)
  listFirmNotes(
    @Param("supplierPartyId", new StandardSchemaPipe(listFirm.pathSchema.shape.supplierPartyId)) rawId: string,
  ): Promise<OperatorNoteBoardV1Response> {
    return this.board(() => this.notes.read({ kind: "firm", supplierPartyId: identifier(rawId) }));
  }

  @Post(addFirm.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: addFirm.operationId, summary: addFirm.summary })
  @ApiResponse({ status: 200, description: addFirm.successResponses[200].description })
  @ApiResponse({ status: 400, description: addFirm.problemResponses[400].description })
  @ApiResponse({ status: 401, description: addFirm.problemResponses[401].description })
  @ApiResponse({ status: 403, description: addFirm.problemResponses[403].description })
  @ApiResponse({ status: 404, description: addFirm.problemResponses[404].description })
  @ApiResponse({ status: 409, description: addFirm.problemResponses[409].description })
  @ApiResponse({ status: 500, description: addFirm.problemResponses[500].description })
  @ApiResponse({ status: 503, description: addFirm.problemResponses[503].description })
  @ResponseSchema(addFirm.successResponses[200].schema)
  addFirmNote(
    @Param("supplierPartyId", new StandardSchemaPipe(addFirm.pathSchema.shape.supplierPartyId)) rawId: string,
    @Body(new StandardSchemaPipe(addFirm.bodySchema)) body: AddOperatorNoteCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorNoteBoardV1Response> {
    return this.add({ kind: "firm", supplierPartyId: identifier(rawId) }, body, principal);
  }

  @Get(matches.handlerPath)
  @ApiOperation({ operationId: matches.operationId, summary: matches.summary })
  @ApiResponse({ status: 200, description: matches.successResponses[200].description })
  @ApiResponse({ status: 400, description: matches.problemResponses[400].description })
  @ApiResponse({ status: 401, description: matches.problemResponses[401].description })
  @ApiResponse({ status: 403, description: matches.problemResponses[403].description })
  @ApiResponse({ status: 500, description: matches.problemResponses[500].description })
  @ApiResponse({ status: 503, description: matches.problemResponses[503].description })
  @ResponseSchema(matches.successResponses[200].schema)
  async listCustomerNoteMatches(
    @Query(new StandardSchemaPipe(matches.querySchema)) query: OperatorCustomerNoteMatchQuery,
  ): Promise<OperatorCustomerNoteMatchesV1Response> {
    try {
      return toOperatorCustomerNoteMatchesResponse(await this.runner.run(this.browse.noteMatches(query.q, maxOperatorNoteMatches)));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(retract.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: retract.operationId, summary: retract.summary })
  @ApiResponse({ status: 200, description: retract.successResponses[200].description })
  @ApiResponse({ status: 400, description: retract.problemResponses[400].description })
  @ApiResponse({ status: 401, description: retract.problemResponses[401].description })
  @ApiResponse({ status: 403, description: retract.problemResponses[403].description })
  @ApiResponse({ status: 404, description: retract.problemResponses[404].description })
  @ApiResponse({ status: 500, description: retract.problemResponses[500].description })
  @ApiResponse({ status: 503, description: retract.problemResponses[503].description })
  @ResponseSchema(retract.successResponses[200].schema)
  retractNote(
    @Param("noteId", new StandardSchemaPipe(retract.pathSchema.shape.noteId)) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorNoteBoardV1Response> {
    return this.board(() => this.notes.retract({ noteId: identifier(rawId), actorPrincipalId: principal.principalId }));
  }
}
