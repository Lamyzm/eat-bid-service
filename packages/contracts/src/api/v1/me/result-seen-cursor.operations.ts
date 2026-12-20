/** @module 책임: v1 내 결과 '확인함' 커서를 앞으로 옮기는 command(`markMyResultsSeen`)의 semantic route와 상태별 schema 계약을 소유한다. */
import { z } from "zod";

import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";

/**
 * 요청에는 시각 하나만 싣는다. 어느 사람·어느 workspace의 커서인지는 세션이 정한다 — 본문에 그 자리를 두지 않아야 다른 사람이나 다른
 * workspace의 커서를 옮기는 길이 계약에 처음부터 없다. 그래서 strict object다.
 *
 * `seenThrough`는 브라우저 시각이 아니라 홈 응답이 준 "보인 새 결과 중 가장 늦은 발행 시각"이다. 브라우저 시각을 보내면 홈을 읽은 뒤
 * 들어온 결과가 보이지도 않은 채 확인 처리된다(ADR 0129 결정 2).
 */
const markMyResultsSeenCommandSchema = z.strictObject({
  seenThrough: instantTextSchema,
}).meta({ id: "MarkMyResultsSeenCommand" });

/**
 * 응답은 command 뒤에 저장된 커서다. 요청보다 늦은 커서가 이미 있으면 그 값이, 요청이 서버 시각보다 늦으면 서버 시각으로 자른 값이
 * 온다. 그래서 요청에 보낸 값과 같다고 가정하지 않는다.
 */
const myResultSeenCursorV1ResponseSchema = z.strictObject({
  seenThrough: instantTextSchema,
}).meta({ id: "MyResultSeenCursorV1Response" });

/**
 * owner 권한을 묻지 않는다. 확인은 그 사람 자신의 기록이라 `member`도 자기 커서를 옮긴다. 403은 신뢰하지 않는 Origin과 계정 초기화
 * 미완료에서만 나온다.
 */
const cursorProblems = {
  400: { description: "요청 본문이 유효하지 않음(시각 형식이 틀리거나 다른 key를 실음)", schema: problemDetailsSchema },
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 계정 초기화 미완료", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const myResultSeenCursorV1Operations = {
  /**
   * 커서를 옮기는 command라 POST다. 저장 상태가 본문과 같아지지 않을 수 있어(뒤로 가지 않고 서버 시각에서 자름) PUT의 교체 의미와
   * 맞지 않는다. 같은 본문을 다시 보내도 결과가 같아 재시도해도 안전하다.
   */
  markMyResultsSeen: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["result-seen-cursor"] },
    operationId: "markMyResultsSeen",
    implementationOwner: "server",
    summary: "내 결과를 주어진 발행 시각까지 확인했다고 남긴다. 커서는 workspace의 사람마다 하나이고 뒤로 가지 않으며"
      + " 서버 시각보다 늦은 값은 서버 시각으로 자른다. 저장된 커서를 돌려준다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: markMyResultsSeenCommandSchema,
    successResponses: {
      200: { description: "커서 저장 성공", schema: myResultSeenCursorV1ResponseSchema },
    },
    problemResponses: cursorProblems,
  }),
} as const;

export const myResultSeenCursorV1OperationRegistry = createOperationRegistry([
  myResultSeenCursorV1Operations.markMyResultsSeen,
] as const);

export { markMyResultsSeenCommandSchema, myResultSeenCursorV1ResponseSchema };

export type MarkMyResultsSeenCommand = z.input<typeof markMyResultsSeenCommandSchema>;
export type MarkMyResultsSeenCommandInput = z.output<typeof markMyResultsSeenCommandSchema>;
export type MyResultSeenCursorV1Response = z.infer<typeof myResultSeenCursorV1ResponseSchema>;
