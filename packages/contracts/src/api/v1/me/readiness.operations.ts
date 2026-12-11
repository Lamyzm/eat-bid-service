/**
 * @module 책임: 고객 `내 계정`의 준비 순서(사업장·이용권·확장)가 읽는 내 준비 상태 조회 operation의 semantic route와 응답 schema를 소유한다
 * (ADR 0096 결정 1, PDR-0017, #688).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 등록(회수하지 않은) 사업장 한 곳의 확장 연결 사실이다. `firstEatObservedAt`은 확장이 eaT에서 이 계정의 그 사업장을 처음 읽은 시각이고,
 * 없으면 `연결 전`이다. 설치 여부는 서버가 알 수 없으므로 싣지 않는다. 사업장 이름은 web이 사업장 목록에서 붙인다 — 같은 사실을 두 응답에 싣지 않는다.
 */
export const myReadinessBusinessSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  firstEatObservedAt: instantTextSchema.nullable(),
}).meta({ id: "MyReadinessBusiness" });

/**
 * 이용권 줄의 사실이다. 값 판정 가운데 이용권 기간 부분만 본다 — 공고마다인 자리 걸림(ADR 0116)은 넣지 않는다(ADR 0096 결정 1).
 * 상태별로 있는 칸이 달라 판별 union으로 둔다. `active`인데 만료일이 없거나 `none`인데 만료일이 있는 응답은 만들 수 없어야 한다.
 * `expiresOn`은 받는 마지막 KST 날짜다 — 연장으로 이어 붙은 줄이 있으면 가장 늦은 끝 − 1일이다(ADR 0089 결정 2). `endingSoon`은 만료일까지
 * 7일 안이며, 운영 고객 목록의 `만료 7일 전`과 같은 창(`operatorCustomerEndingWindowDays`)을 써야 두 화면이 어긋나지 않는다.
 */
export const myReadinessPassSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("none") }),
  z.strictObject({ state: z.literal("active"), expiresOn: kstDateTextSchema, endingSoon: z.boolean() }),
  // 만료한 고객도 다시 시작하기 안내에 마지막 만료일을 쓴다.
  z.strictObject({ state: z.literal("ended"), expiresOn: kstDateTextSchema }),
]).meta({ id: "MyReadinessPass" });

const myReadinessV1ResponseSchema = z.strictObject({
  businesses: z.array(myReadinessBusinessSchema).max(maxRegisteredBusinesses),
  pass: myReadinessPassSchema,
}).meta({ id: "MyReadinessV1Response" });

/**
 * 새 operation으로 두는 까닭: 세션·`getMyOperatorContact`·사업장 목록은 strict 응답이라 key를 더하면 옛 web이 깨진다(ADR 0096 결정 1).
 * 이용권과 상관없이 읽는다 — 이용권이 없는 고객이 다음 할 일을 보는 화면이다. 읽기 실패는 지어낸 기본값 200이 아니라 503이다.
 */
export const myReadinessV1Operations = {
  getMyReadiness: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["readiness"] },
    operationId: "getMyReadiness",
    implementationOwner: "server",
    summary: "내 계정의 준비 상태를 조회한다. 등록 사업장마다 확장이 eaT에서 처음 읽은 시각과, 이용권 기간 판정(없음·이용 중·만료)을 돌려준다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "준비 상태 조회 성공", schema: myReadinessV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myReadinessV1OperationRegistry = createOperationRegistry([
  myReadinessV1Operations.getMyReadiness,
] as const);

export { myReadinessV1ResponseSchema };

export type MyReadinessBusiness = z.infer<typeof myReadinessBusinessSchema>;
export type MyReadinessPass = z.infer<typeof myReadinessPassSchema>;
export type MyReadinessV1Response = z.infer<typeof myReadinessV1ResponseSchema>;
