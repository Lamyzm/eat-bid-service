/** @module 책임: 내 계정 초기화와 등록 사업자·위치 command의 HTTP 계약을 use case와 공개 응답으로 잇는다. */
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  accountInitializationFields,
  meV1Operations,
  type AccountInitializationCommandInput,
  type AccountInitializationV1Response,
  type MyBusinessRevocationV1Response,
  type MyBusinessesQuery,
  type MyBusinessesV1Response,
  type MyBusinessV1Response,
  type RegisterMyBusinessCommandInput,
  type SetMyBusinessLocationCommandInput,
} from "@eatbid/contracts";
import type { AuthenticatedSubject } from "../../../../platform/auth/auth-identity";
import { CurrentPrincipal, ProviderSubject } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard, ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import {
  FieldReportingSchemaPipe,
  InvalidFieldsException,
  StandardSchemaPipe,
} from "../../../../platform/http/standard-schema.pipe";
import {
  AccountDependencyUnavailable,
  RegisteredBusinessConflict,
  RegisteredBusinessForbidden,
  RegisteredBusinessNotFound,
  WorkspaceRoleForbidden,
} from "../../application/account-repository";
import {
  ConsentedTermsStale,
  InitializeCurrentAccount,
  SignupDetailsRequired,
} from "../../application/initialize-current-account";
import {
  ChangeMyBusinessLocation,
  ListMyBusinesses,
  RegisterMyBusiness,
  RevokeMyBusiness,
} from "../../application/manage-my-businesses";
import {
  toAccountInitializationResponse,
  toMyBusinessesResponse,
  toMyBusinessResponse,
  toMyBusinessRevocationResponse,
} from "./account.presenter";

const initialize = meV1Operations.initializeCurrentAccount;
const list = meV1Operations.listMyBusinesses;
const register = meV1Operations.registerMyBusiness;
const setLocation = meV1Operations.setMyBusinessLocation;
const clearLocation = meV1Operations.clearMyBusinessLocation;
const revoke = meV1Operations.revokeMyBusiness;

/** use case의 예상 실패만 공개 taxonomy로 번역하고 알 수 없는 결함은 전역 필터에 맡긴다. */
function translate(error: unknown): never {
  if (error instanceof AccountDependencyUnavailable) {
    // 원인을 붙여야 필터가 오류 종류와 자리를 로그에 남긴다. 원문(message)과 응답 본문에는 실리지 않는다(#445).
    throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
  }
  if (error instanceof RegisteredBusinessConflict || error instanceof ConsentedTermsStale) {
    throw new ConflictException({ code: "CONFLICT" });
  }
  // 본문 없이 새 계정을 만들려 했다. 빈 본문을 보낸 것과 같은 답이라 네 칸을 모두 짚는다.
  if (error instanceof SignupDetailsRequired) throw new InvalidFieldsException(accountInitializationFields);
  // 403 본문에 어떤 워크스페이스·사업자인지, 역할 부족인지 적지 않는다. ProblemDetails는 strict object라
  // 애초에 추가 필드가 불가능하고, 세 원인을 응답에서 갈라 주면 남의 자원의 존재가 새어 나간다.
  if (error instanceof RegisteredBusinessForbidden || error instanceof WorkspaceRoleForbidden) {
    throw new ForbiddenException();
  }
  if (error instanceof RegisteredBusinessNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  throw error;
}

@Controller({
  path: initialize.controllerPath,
  version: initialize.version ?? VERSION_NEUTRAL,
})
export class MeController {
  constructor(
    private readonly initializeCurrentAccount: InitializeCurrentAccount,
    private readonly listMyBusinesses: ListMyBusinesses,
    private readonly registerMyBusiness: RegisterMyBusiness,
    private readonly changeMyBusinessLocation: ChangeMyBusinessLocation,
    private readonly revokeMyBusiness: RevokeMyBusiness,
    private readonly effectRunner: EffectRunner,
  ) {}

  // 초기화만 principal이 아직 없어도 되는 요청이다. 다른 handler는 app 관계를 이미 요구한다.
  @Post(initialize.handlerPath)
  @HttpCode(200)
  @UseGuards(ProviderSessionGuard)
  @ApiOperation({ operationId: initialize.operationId, summary: initialize.summary })
  @ApiResponse({ status: 200, description: initialize.successResponses[200].description })
  @ApiResponse({ status: 400, description: initialize.problemResponses[400].description })
  @ApiResponse({ status: 401, description: initialize.problemResponses[401].description })
  @ApiResponse({ status: 403, description: initialize.problemResponses[403].description })
  @ApiResponse({ status: 409, description: initialize.problemResponses[409].description })
  @ResponseSchema(initialize.successResponses[200].schema)
  async initialize(
    @ProviderSubject() subject: AuthenticatedSubject,
    @Body(new FieldReportingSchemaPipe(initialize.bodySchema, accountInitializationFields))
    signup: AccountInitializationCommandInput | undefined,
  ): Promise<AccountInitializationV1Response> {
    try {
      // use case는 내부 record를 돌려주고 wire 직렬화는 presenter가 한다(ADR 0045 결정 1).
      return toAccountInitializationResponse(
        await this.effectRunner.run(this.initializeCurrentAccount.execute(subject.subject, signup)),
      );
    } catch (error) {
      return translate(error);
    }
  }

  @Get(list.handlerPath)
  @UseGuards(PrincipalGuard)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 400, description: list.problemResponses[400].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ResponseSchema(list.successResponses[200].schema)
  async list(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(list.querySchema)) query: MyBusinessesQuery,
  ): Promise<MyBusinessesV1Response> {
    try {
      const includeSupplierLabel = query.include === "supplier-label";
      return toMyBusinessesResponse(await this.effectRunner.run(
        this.listMyBusinesses.execute(principal, { includeSupplierLabel }),
      ));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(register.handlerPath)
  @HttpCode(201)
  @UseGuards(PrincipalGuard)
  @ApiOperation({ operationId: register.operationId, summary: register.summary })
  @ApiResponse({ status: 201, description: register.successResponses[201].description })
  @ApiResponse({ status: 403, description: register.problemResponses[403].description })
  @ApiResponse({ status: 409, description: register.problemResponses[409].description })
  @ResponseSchema(register.successResponses[201].schema)
  async register(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    // 정규화 이전 입력이 아니라 pipe가 검증·정규화한 출력 타입을 받는다. 두 타입이 다른 이유는 사업자번호
    // command가 사용자 표기를 canonical 숫자로 바꾸기 때문이며, 수기 shape를 쓰면 그 차이가 지워진다.
    @Body(new StandardSchemaPipe(register.bodySchema)) body: RegisterMyBusinessCommandInput,
  ): Promise<MyBusinessV1Response> {
    try {
      return toMyBusinessResponse(await this.effectRunner.run(
        this.registerMyBusiness.execute({ principal, businessNumber: body.businessNumber }),
      ));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(setLocation.handlerPath)
  @UseGuards(PrincipalGuard)
  @ApiOperation({ operationId: setLocation.operationId, summary: setLocation.summary })
  @ApiResponse({ status: 200, description: setLocation.successResponses[200].description })
  @ApiResponse({ status: 403, description: setLocation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: setLocation.problemResponses[404].description })
  @ResponseSchema(setLocation.successResponses[200].schema)
  async setLocation(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(setLocation.pathSchema.shape.businessId)) businessId: string,
    @Body(new StandardSchemaPipe(setLocation.bodySchema)) body: SetMyBusinessLocationCommandInput,
  ): Promise<MyBusinessV1Response> {
    return this.changeLocation(principal, businessId, body.addressText);
  }

  @Delete(clearLocation.handlerPath)
  @UseGuards(PrincipalGuard)
  @ApiOperation({ operationId: clearLocation.operationId, summary: clearLocation.summary })
  @ApiResponse({ status: 200, description: clearLocation.successResponses[200].description })
  @ApiResponse({ status: 403, description: clearLocation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: clearLocation.problemResponses[404].description })
  @ResponseSchema(clearLocation.successResponses[200].schema)
  async clearLocation(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(clearLocation.pathSchema.shape.businessId)) businessId: string,
  ): Promise<MyBusinessV1Response> {
    return this.changeLocation(principal, businessId, null);
  }

  // 등록 경로 자체를 지운다. 위치 해제(`.../location`)와 경로가 달라 두 command가 섞이지 않는다.
  @Delete(revoke.handlerPath)
  @UseGuards(PrincipalGuard)
  @ApiOperation({ operationId: revoke.operationId, summary: revoke.summary })
  @ApiResponse({ status: 200, description: revoke.successResponses[200].description })
  @ApiResponse({ status: 403, description: revoke.problemResponses[403].description })
  @ApiResponse({ status: 404, description: revoke.problemResponses[404].description })
  @ResponseSchema(revoke.successResponses[200].schema)
  async revoke(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(revoke.pathSchema.shape.businessId)) businessId: string,
  ): Promise<MyBusinessRevocationV1Response> {
    try {
      return toMyBusinessRevocationResponse(await this.effectRunner.run(this.revokeMyBusiness.execute({
        principal,
        // path parameter는 계약이 검증한 canonical decimal text이므로 Number를 거치지 않고 bigint로 연다.
        registeredBusinessId: BigInt(businessId),
      })));
    } catch (error) {
      return translate(error);
    }
  }

  private async changeLocation(
    principal: ResolvedPrincipal,
    businessId: string,
    addressText: string | null,
  ): Promise<MyBusinessV1Response> {
    try {
      return toMyBusinessResponse(await this.effectRunner.run(this.changeMyBusinessLocation.execute({
        principal,
        // path parameter는 계약이 검증한 canonical decimal text이므로 Number를 거치지 않고 bigint로 연다.
        registeredBusinessId: BigInt(businessId),
        addressText,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
