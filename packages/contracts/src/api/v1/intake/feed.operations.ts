/** @module 책임: v1 오늘 전국 소식 목록 읽기(`listIntakeFeed`)의 semantic route·query와 상태별 공개 schema 계약을 소유한다(#1182). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { intakeFeedV1ResponseSchema } from "./feed.response";
import { intakeNationalIncludeSchema } from "./regions.operations";
import { intakeRegionMaxSigungus } from "./regions.response";
import { intakeTodayKindSchema } from "./today.response";

/** query string은 값 하나와 여럿을 구분하지 못해 파싱 직전에 배열로 편다. 지역 건수 응답이 싣는 시군구는 모두 고를 수 있다. */
const intakeFeedSigunguSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(intakeRegionMaxSigungus),
);

type IntakeFeedRuleQuery = { kind?: string; sido?: string; sigungu?: readonly string[]; before?: string; group?: string; after?: string };

/** 서로 기대는 칸이 빠졌거나 함께 쓸 수 없으면 400이다 — 조용히 무시하면 화면이 고른 지역의 목록을 받았다고 믿는다. */
function intakeFeedRule<Query extends IntakeFeedRuleQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { kind, sido, sigungu, before, group, after } = ctx.value;
  const reject = (message: string, path: string) => ctx.issues.push({ code: "custom", message, input: ctx.value, path: [path] });
  if (sigungu !== undefined && sido === undefined) reject("시군구는 시도와 함께 고릅니다.", "sigungu");
  if (group !== undefined && kind === undefined) reject("묶음 하나를 읽을 때는 갈래를 함께 보냅니다.", "kind");
  if (group !== undefined && before !== undefined) reject("묶음 하나와 다음 쪽은 함께 읽지 않습니다.", "before");
  if (after !== undefined && group === undefined) reject("이어 읽을 줄은 묶음과 함께 보냅니다.", "after");
}

/**
 * 거름은 갈래(`kind`, 없으면 둘 다)와 eaT **공고지역** 시도·시군구 code value id다. 시군구는 한 시도 안에서 여럿을 고르며 그 가운데 하나에
 * 속하면 걸린다. 참가제한지역은 다른 체계라 받지 않는다(AGENTS 6).
 *
 * 쪽 읽기는 `before`(앞 쪽 응답의 값)보다 이른 묶음을 잇는다. 시각으로 잇기 때문에 새 묶음이 들어와도 앞 쪽과 겹치거나 빠지지 않는다.
 * 묶음 하나의 나머지는 `kind`+`group`(그 묶음의 `arrivedAt` 그대로)+`after`(보이는 마지막 줄의 공고 id)로 읽는다. 응답은 그 묶음 하나이고
 * `total`은 거름 전체의 수 그대로다. 그 사이 묶음이 사라졌으면 `groups`가 빈다. `include`는 지역 건수(`getIntakeRegionCounts`)와 같다.
 */
export const intakeFeedQuerySchema = z.strictObject({
  kind: intakeTodayKindSchema.optional(),
  sido: positiveBigintTextSchema.optional(),
  sigungu: intakeFeedSigunguSchema.optional(),
  before: instantTextSchema.optional(),
  group: instantTextSchema.optional(),
  after: positiveBigintTextSchema.optional(),
  include: intakeNationalIncludeSchema.optional(),
}).check(intakeFeedRule).meta({ id: "IntakeFeedQuery" });
export type IntakeFeedQuery = z.infer<typeof intakeFeedQuerySchema>;

/** 계정과 무관한 공개 사실이라 이용권을 묻지 않고, 오늘 수집과 같이 로그인 뒤에만 연다. */
export const intakeFeedV1Operations = {
  listIntakeFeed: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "intake", segments: ["feed"] },
    operationId: "listIntakeFeed",
    implementationOwner: "server",
    summary: "오늘(KST) 새 공고와 결과를 들어온 시각이 늦은 묶음부터 섞어 낸다. 오늘 들어온 것이 없으면 7일 안에서 가장 최근에 들어온 날의 것을 낸다. 묶음마다 앞 7줄을 싣고 나머지는 묶음 하나로 다시 읽는다.",
    tags: ["수집 표지"],
    pathSchema: z.undefined(),
    querySchema: intakeFeedQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "오늘 전국 소식 조회 성공", schema: intakeFeedV1ResponseSchema } },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const intakeFeedV1OperationRegistry = createOperationRegistry([intakeFeedV1Operations.listIntakeFeed] as const);
