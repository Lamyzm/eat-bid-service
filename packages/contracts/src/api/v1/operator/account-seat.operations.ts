/** @module 책임: v1 운영자 계정 자리 보기, 넣기, 빼기와 고를 자리 목록 operation의 semantic route와 상태별 schema를 소유한다(ADR 0152). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  addOperatorAccountSeatsCommandSchema,
  maxAccountSeats,
  operatorAccountSeatsSchema,
  operatorOccupiedSeatSchema,
  operatorSeatAreaGroupSchema,
  operatorSeatAuctionCountsSchema,
} from "./account-seat.resource";

const operatorAccountSeatsV1ResponseSchema = operatorAccountSeatsSchema.meta({ id: "OperatorAccountSeatsV1Response" });

const operatorSeatsV1ResponseSchema = z.strictObject({
  areaGroups: z.array(operatorSeatAreaGroupSchema).max(64),
  occupied: z.array(operatorOccupiedSeatSchema).max(maxAccountSeats),
  // 참가제한지역 mart의 활성 build나 그 build의 12달 줄이 아직 없으면 null이다. 모두 0건이라는 뜻이 아니다.
  auctionCounts: operatorSeatAuctionCountsSchema.nullable(),
  asOf: instantTextSchema,
}).meta({ id: "OperatorSeatsV1Response" });

/** 시도 `전체`로 열린 공고 수를 함께 묻는다. 이 query가 없던 서버의 자리 목록은 query를 읽지 않으므로 400이 아니라 무시한다. */
const operatorSeatsQuerySchema = z.strictObject({
  include: z.literal("whole-sido").optional(),
}).meta({ id: "OperatorSeatsQuery" });

const workspacePathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });
const accountSeatPathSchema = workspacePathSchema.safeExtend({ accountSeatId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 자리와 겹침은 고객 화면에 열지 않는다(ADR 0152 결정 7). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;
const accountProblems = { ...operatorProblems, 404: { description: "계정이 없음", schema: problemDetailsSchema } } as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 계정 자리"];
const route = { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "seats"] } as const;

export const operatorAccountSeatV1Operations = {
  getOperatorAccountSeats: defineOperation({
    method: "get",
    versioning,
    route,
    operationId: "getOperatorAccountSeats",
    implementationOwner: "server",
    summary: "계정 하나가 든 자리(지역과 품목)와 같은 자리의 다른 계정, 자리를 바꾼 기록을 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "계정 자리 조회 성공", schema: operatorAccountSeatsV1ResponseSchema },
    },
    problemResponses: accountProblems,
  }),
  addOperatorAccountSeats: defineOperation({
    method: "post",
    versioning,
    route,
    operationId: "addOperatorAccountSeats",
    implementationOwner: "server",
    summary: "계정을 고른 지역과 품목의 모든 짝에 넣고, 넣은 뒤의 자리를 돌려준다. 이미 든 자리는 그대로이고 다른 계정이 있어도 막지 않는다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: addOperatorAccountSeatsCommandSchema,
    successResponses: {
      200: { description: "넣은 뒤의 계정 자리", schema: operatorAccountSeatsV1ResponseSchema },
    },
    problemResponses: {
      ...accountProblems,
      400: { description: "요청 형식 오류 또는 자리로 고를 수 없는 지역", schema: problemDetailsSchema },
    },
  }),
  removeOperatorAccountSeat: defineOperation({
    method: "delete",
    versioning,
    route: { resource: "operator", segments: [...route.segments, pathParameter("accountSeatId")] },
    operationId: "removeOperatorAccountSeat",
    implementationOwner: "server",
    summary: "계정을 자리 하나에서 빼고, 뺀 뒤의 자리를 돌려준다. 줄을 지우지 않고 뺀 때와 운영자를 남긴다. 이미 뺀 자리면 바뀌지 않는다.",
    tags,
    pathSchema: accountSeatPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "뺀 뒤의 계정 자리", schema: operatorAccountSeatsV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "계정이 없거나 그 계정의 자리가 아님", schema: problemDetailsSchema },
    },
  }),
  listOperatorSeats: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["seats"] },
    operationId: "listOperatorSeats",
    implementationOwner: "server",
    summary: "자리로 고를 수 있는 지역을 시도 묶음으로, 지금 계정이 든 자리를 그 계정들과 함께, 지역마다 최근 12달 공고 수를 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorSeatsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "고를 자리 조회 성공", schema: operatorSeatsV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "조건 형식 오류", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorAccountSeatV1OperationRegistry = createOperationRegistry([
  operatorAccountSeatV1Operations.getOperatorAccountSeats,
  operatorAccountSeatV1Operations.addOperatorAccountSeats,
  operatorAccountSeatV1Operations.removeOperatorAccountSeat,
  operatorAccountSeatV1Operations.listOperatorSeats,
] as const);

export type OperatorAccountSeatsV1Response = z.infer<typeof operatorAccountSeatsV1ResponseSchema>;
export type OperatorSeatsV1Response = z.infer<typeof operatorSeatsV1ResponseSchema>;
export type OperatorSeatsQuery = z.output<typeof operatorSeatsQuerySchema>;
