/**
 * @module 책임: 업체 상세·업체 찾기의 operation 셋 — 머리·요약, 넣은 공고, 이름 검색 — 의 semantic route·입력·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { repeated } from "../../../common/repeated-query";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { firmBidsQuerySchema, firmBidsV1ResponseSchema } from "./bids.response";
import { firmProfileV1ResponseSchema } from "./profile.response";
import { firmBundleDefaultSchema, firmScopeQuerySchema } from "./scope";
import { firmSearchQuerySchema, firmSearchV1ResponseSchema } from "./search-firms.response";

/** 업체는 `core.supplier_party`의 숫자 id다. 이름·사업자번호 문자열은 받지 않는다(AGENTS 2, ADR 0099 결정 4). */
const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });

export const FIRM_PROFILE_INCLUDES = ["top-details", "collected"] as const;

/**
 * 머리·요약의 입력이다. 축을 보내지 않으면 `bundle`이 기본 묶음을 정하고, 기간을 보내지 않으면 12달(넣은 공고가 없으면 2년)이다.
 *
 * `include=top-details`면 자주 넣은 학교 줄에 `lastOpenedAt`, 가져간 업체 줄에 `awardedBidRate`를 싣는다(#1118). 덧붙임을 요청한 쪽만
 * 받게 하는 까닭은 응답 schema가 strict라 key를 그냥 더하면 그 key를 모르는 옛 web이 응답을 계약 위반으로 읽기 때문이다. `include=collected`면
 * 숫자가 담은 결과 수집의 범위(`meta.collected`, ADR 0140)를 싣는다.
 */
export const firmProfileQuerySchema = firmScopeQuerySchema.safeExtend({
  bundle: firmBundleDefaultSchema.default("most-entered"),
  include: repeated(z.enum(FIRM_PROFILE_INCLUDES), FIRM_PROFILE_INCLUDES.length).optional(),
}).meta({ id: "FirmProfileQuery" });

export type FirmProfileQuery = z.output<typeof firmProfileQuerySchema>;

const accountProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 다른 업체의 이력을 보이는 화면이라 계정을 묻고 계정 이용권이 있을 때만 연다(ADR 0099 결정 6). 이용권이 없으면 200 `no-pass`다 — 세션·계정
 * 문제(401·403)와 가른다. eaT가 공개한 명단·결과를 실명으로 보이되 누가 우리 고객인지는 어느 응답에도 싣지 않는다(PDR-0027 결정 6).
 * 업체 회차 mart의 활성 build(ADR 0099)와 그 뒤에 수집한 공고(ADR 0140)를 합쳐 읽는다.
 */
export const firmV1Operations = {
  searchFirms: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "firms", segments: [] },
    operationId: "searchFirms",
    implementationOwner: "server",
    summary: "업체 이름(가장 최근 명단 상호)의 부분일치로 업체를 찾아 상호가 검색어와 같은 업체 먼저, 마지막 투찰 늦은 순으로 100줄씩 내고"
      + " 계정마다 KST 하루 새 검색 횟수를 센다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: firmSearchQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 이용권이 없으면 `no-pass`다", schema: firmSearchV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "검색어나 커서가 유효하지 않음", schema: problemDetailsSchema },
      ...accountProblems,
      429: { description: "오늘(KST) 업체 검색 횟수를 다 씀", schema: problemDetailsSchema },
    },
  }),
  getFirmProfile: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "firms", segments: [pathParameter("supplierPartyId")] },
    operationId: "getFirmProfile",
    implementationOwner: "server",
    summary: "업체 하나의 이름·이전 이름·주로 낸 지역·마지막 투찰과, 고른 기간·묶음에서 넣은 공고·결과·낙찰 값 가운데·보통 참여·달별 막대·"
      + "품목·자주 넣은 학교·가져간 업체를 근거 build와 함께 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: firmPathSchema,
    querySchema: firmProfileQuerySchema.default({ bundle: "most-entered" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 이용권이 없으면 `no-pass`, 활성 build가 없으면 머리 이름과 빈 요약이다", schema: firmProfileV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "업체 id나 query가 유효하지 않음", schema: problemDetailsSchema },
      ...accountProblems,
      404: { description: "업체를 찾을 수 없음", schema: problemDetailsSchema },
    },
  }),
  listFirmBids: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "firms", segments: [pathParameter("supplierPartyId"), "bids"] },
    operationId: "listFirmBids",
    implementationOwner: "server",
    summary: "업체 하나가 고른 기간·묶음에서 넣은 공고를 개찰 늦은 순으로 커서 쪽마다 내고, 줄마다 이 업체 값·하한선·낙찰 값·낙찰 업체를 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: firmPathSchema,
    querySchema: firmBidsQuerySchema.default({ period: "12m", result: "all", limit: 20 }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 이용권이 없으면 `no-pass`다", schema: firmBidsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "업체 id나 query가 유효하지 않음 또는 커서의 공고가 범위에 없음", schema: problemDetailsSchema },
      ...accountProblems,
      404: { description: "업체를 찾을 수 없음", schema: problemDetailsSchema },
      409: { description: "커서를 만든 build가 더는 활성이 아니거나 그 뒤에 수집한 결과로 커서의 공고가 범위에서 빠짐. 처음 쪽부터 다시 읽는다", schema: problemDetailsSchema },
    },
  }),
} as const;

export const firmV1OperationRegistry = createOperationRegistry([
  firmV1Operations.searchFirms,
  firmV1Operations.getFirmProfile,
  firmV1Operations.listFirmBids,
] as const);
