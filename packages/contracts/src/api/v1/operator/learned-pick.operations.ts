/** @module 책임: v1 운영자 학습 맞춤 스위치 목록·켜기·끄기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0076 결정 7). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  enableLearnedPickCommandSchema,
  learnedPickSwitchCommandResultSchema,
  operatorLearnedPickSwitchSchema,
} from "./learned-pick.resource";

/** 켜진 스위치 상한이다. 워크스페이스마다 하나라 시범 동안은 몇 줄이다. 넘으면 페이지를 만든다. */
export const maxOperatorLearnedPickSwitches = 500;

const operatorLearnedPickSwitchesV1ResponseSchema = z.strictObject({
  // 지금 켜진 스위치다. 켠 시각이 늦은 것부터다.
  switches: z.array(operatorLearnedPickSwitchSchema).max(maxOperatorLearnedPickSwitches),
  asOf: instantTextSchema,
}).meta({ id: "OperatorLearnedPickSwitchesV1Response" });

const learnedPickSwitchPathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });

/**
 * 운영자 권한(`app.operator_grant`)이 있어야 한다. 없으면 403이다. 스위치는 어느 손님 업체에 학습 맞춤 값을 계산하고 보일지를
 * 정하므로(ADR 0076 결정 3) 손님 화면에 열지 않는다.
 */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const commandProblems = {
  ...operatorProblems,
  400: { description: "명령 형식 오류", schema: problemDetailsSchema },
  404: { description: "워크스페이스가 없음", schema: problemDetailsSchema },
} as const;

export const operatorLearnedPickV1Operations = {
  listLearnedPickSwitches: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["learned-pick-switches"] },
    operationId: "listLearnedPickSwitches",
    implementationOwner: "server",
    summary: "지금 켜진 학습 맞춤 스위치를 워크스페이스·업체·등록 연결 여부와 함께 조회한다.",
    tags: ["운영자 학습 맞춤"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "스위치 목록 조회 성공", schema: operatorLearnedPickSwitchesV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  enableLearnedPick: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["learned-pick-switches"] },
    operationId: "enableLearnedPick",
    implementationOwner: "server",
    summary: "워크스페이스 하나에 학습 맞춤 업체 하나를 켠다. 등록 사업자가 그 업체에 이어져야 하고 워크스페이스마다 하나다."
      + " 켜지 못하면 이유를 결과로 돌려준다.",
    tags: ["운영자 학습 맞춤"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: enableLearnedPickCommandSchema,
    successResponses: {
      200: { description: "켰거나 켜지 못한 이유", schema: learnedPickSwitchCommandResultSchema },
    },
    problemResponses: commandProblems,
  }),
  disableLearnedPick: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["learned-pick-switches", pathParameter("workspaceId"), "disabling"] },
    operationId: "disableLearnedPick",
    implementationOwner: "server",
    summary: "워크스페이스의 학습 맞춤 스위치를 끈다. 줄을 지우지 않고 끈 사람과 시각을 남기며, 다음 요청부터 지금 계산식 값이다.",
    tags: ["운영자 학습 맞춤"],
    pathSchema: learnedPickSwitchPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "껐거나 끄지 못한 이유", schema: learnedPickSwitchCommandResultSchema },
    },
    problemResponses: commandProblems,
  }),
} as const;

export const operatorLearnedPickV1OperationRegistry = createOperationRegistry([
  operatorLearnedPickV1Operations.listLearnedPickSwitches,
  operatorLearnedPickV1Operations.enableLearnedPick,
  operatorLearnedPickV1Operations.disableLearnedPick,
] as const);

export type OperatorLearnedPickSwitchesV1Response = z.infer<typeof operatorLearnedPickSwitchesV1ResponseSchema>;
