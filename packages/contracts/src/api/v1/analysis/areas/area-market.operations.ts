/**
 * @module 책임: 심화 분석 지역의 공개 사실 operation 다섯(`getNationalAreas`·`getAreaSummary`·`getAreaDistribution`·`listAreaOrganizations`·
 * `listAreaWinners`)의 semantic route·query·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../../operation";
import { areaDistributionV1ResponseSchema, areaSummaryV1ResponseSchema } from "./area-detail.response";
import { areaConditionsQuerySchema } from "./area-market.resource";
import { nationalAreasV1ResponseSchema } from "./area-national.response";
import { areaOrganizationsV1ResponseSchema, areaWinnersV1ResponseSchema } from "./area-tables.response";

/** 지역은 eaT 참가제한지역 code value의 숫자 id다(AGENTS 2·6). */
const areaPathSchema = z.strictObject({ eligibilityAreaId: positiveBigintTextSchema });

/**
 * 전국 탭은 품목·기초금액 칸이 없다(05 §5.4) — 같은 query family에서 두 축을 뺀다. `include=awarded`면 낙찰 공고 수와 시도 낙찰 값 가운데를
 * 함께 싣는다(core9 전국 표, #1108). 배포 중 옛 web이 모르는 key를 받지 않게 요청한 쪽에만 싣는다(time-and-value-contracts §7).
 */
export const nationalAreasQuerySchema = areaConditionsQuerySchema.omit({ item: true, baseAmountBand: true })
  .safeExtend({ include: z.literal("awarded").optional() })
  .meta({ id: "NationalAreasQuery" });

const areaProblems = {
  400: { description: "지역 id나 query가 유효하지 않음", schema: problemDetailsSchema },
  ...unauthenticatedProblemResponse,
  404: { description: "eaT 참가제한지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const areaQuery = areaConditionsQuerySchema.default({ period: "12m" });

/**
 * 분포 query다. `bins=fine`이면 0~+0.3%p를 0.01%p 칸으로 센다(core9 분포 그림, #1109). 응답 꼴은 같고 경계만 다르다 — 경계는 응답이
 * 싣는다.
 */
export const areaDistributionQuerySchema = areaConditionsQuerySchema
  .safeExtend({ bins: z.literal("fine").optional() })
  .meta({ id: "AreaDistributionQuery" });
export type AreaDistributionQuery = z.output<typeof areaDistributionQuerySchema>;
const noBuild = "활성 build가 없으면 숫자가 0·`too-few`이고 meta 계보가 null이다";

/**
 * 공개 사실이라 계정과 무관하게 같은 답이고 로그인만 묻는다(ADR 0028·0113). 계정 몫(내 지역·내 성적)은 `me/areas`가 맡는다.
 * 숫자는 모두 활성 참가제한지역 회차 mart(`eligibility_round`) 한 build에서 나온다(ADR 0121 결정 1).
 */
export const areaMarketV1Operations = {
  getNationalAreas: defineOperation({
    method: "get",
    versioning,
    route: { resource: "analysis", segments: ["areas"] },
    operationId: "getNationalAreas",
    implementationOwner: "server",
    summary: "전국 시도마다 지도 도형 키·공고 수 사분위·보통 참여와 그 시도의 참가제한지역마다 공고 수·낙찰 값 가운데(하한선 위 %p)를 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: nationalAreasQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: `조회 성공. ${noBuild}`, schema: nationalAreasV1ResponseSchema } },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: areaProblems[500],
      503: areaProblems[503],
    },
  }),
  getAreaSummary: defineOperation({
    method: "get",
    versioning,
    route: { resource: "analysis", segments: ["areas", pathParameter("eligibilityAreaId"), "summary"] },
    operationId: "getAreaSummary",
    implementationOwner: "server",
    summary: "참가제한지역 하나의 요약(공고·학교 수, 낙찰 값 가운데, 보통 참여, 하한미달 비율, 함께 연 공고)과 조건 칸마다 바꾸면 남는 건수를 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: areaPathSchema,
    querySchema: areaQuery,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: `조회 성공. ${noBuild}`, schema: areaSummaryV1ResponseSchema } },
    problemResponses: areaProblems,
  }),
  getAreaDistribution: defineOperation({
    method: "get",
    versioning,
    route: { resource: "analysis", segments: ["areas", pathParameter("eligibilityAreaId"), "distribution"] },
    operationId: "getAreaDistribution",
    implementationOwner: "server",
    summary: "참가제한지역 하나의 낙찰 값을 하한선 기준 구간으로 세고 개찰 달마다 공고 수·낙찰 값 가운데를 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: areaPathSchema,
    querySchema: areaDistributionQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: `조회 성공. ${noBuild}`, schema: areaDistributionV1ResponseSchema } },
    problemResponses: areaProblems,
  }),
  listAreaOrganizations: defineOperation({
    method: "get",
    versioning,
    route: { resource: "analysis", segments: ["areas", pathParameter("eligibilityAreaId"), "organizations"] },
    operationId: "listAreaOrganizations",
    implementationOwner: "server",
    summary: "참가제한지역 하나에서 공고를 낸 학교(기관)마다 공고·낙찰 수, 마지막 개찰, 지금 열린 공고 수를 공고 많은 순으로 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: areaPathSchema,
    querySchema: areaQuery,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: `조회 성공. ${noBuild}`, schema: areaOrganizationsV1ResponseSchema } },
    problemResponses: areaProblems,
  }),
  listAreaWinners: defineOperation({
    method: "get",
    versioning,
    route: { resource: "analysis", segments: ["areas", pathParameter("eligibilityAreaId"), "winners"] },
    operationId: "listAreaWinners",
    implementationOwner: "server",
    summary: "참가제한지역 하나에서 낙찰한 업체마다 실명과 낙찰 수, 마지막 낙찰을 낙찰 많은 순으로 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: areaPathSchema,
    querySchema: areaQuery,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: `조회 성공. ${noBuild}`, schema: areaWinnersV1ResponseSchema } },
    problemResponses: areaProblems,
  }),
} as const;

export const areaMarketV1OperationRegistry = createOperationRegistry([
  areaMarketV1Operations.getNationalAreas,
  areaMarketV1Operations.getAreaSummary,
  areaMarketV1Operations.getAreaDistribution,
  areaMarketV1Operations.listAreaOrganizations,
  areaMarketV1Operations.listAreaWinners,
] as const);

export type NationalAreasQuery = z.output<typeof nationalAreasQuerySchema>;
