/** @module 책임: 로그인 없이 링크로 여는 투찰 기록 operation의 semantic route와 상태별 schema를 소유한다(ADR 0163). */
import { z } from "zod";

import { firmRecordTokenTextSchema } from "../../../atoms/firm-record-token";
import { problemDetailsSchema } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { firmRecordSchema } from "./resource";

export const firmRecordV1Operations = {
  getFirmRecord: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "firm-records", segments: [pathParameter("token")] },
    operationId: "getFirmRecord",
    implementationOwner: "server",
    summary: "링크의 값으로 업체 한 곳의 지난달까지 12달 투찰 기록을 조회한다. 로그인을 묻지 않는다.",
    tags: ["투찰 기록"],
    pathSchema: z.strictObject({ token: firmRecordTokenTextSchema }),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "투찰 기록 조회 성공", schema: firmRecordSchema } },
    problemResponses: {
      400: { description: "링크 값의 꼴이 아님", schema: problemDetailsSchema },
      404: { description: "링크가 없거나 끄거나 기한이 지남. 셋을 가르지 않는다", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const firmRecordV1OperationRegistry = createOperationRegistry([firmRecordV1Operations.getFirmRecord] as const);
