/** @module 책임: v1 운영자가 업체와의 통화를 기록하는 목록, 맡기, 통화 시작과 결과 operation의 semantic route와 상태별 schema를 소유한다(ADR 0158). */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  maxOperatorCallListFirms,
  maxOperatorContactedFirms,
  maxOperatorFirmCalls,
  operatorCallFirmSchema,
  operatorCallListAddOutcomeSchema,
  operatorCallListOrderCommandSchema,
  operatorCallListOrderOutcomeSchema,
  operatorCallListPlaceSchema,
  operatorCallListRemoveOutcomeSchema,
  operatorCallRecordOutcomeSchema,
  operatorCallStartOutcomeSchema,
  operatorCallerSchema,
  operatorClosestNextRankSchema,
  operatorContactedFirmSchema,
  operatorFirmCallSchema,
  operatorFirmHoldOutcomeSchema,
  operatorSeatConfirmationSchema,
  recordOperatorCallResultCommandSchema,
} from "./firm-call.resource";
import { operatorRecommendableBidsQuerySchema } from "./firm-list.resource";

/**
 * 목록과 통화 재료가 함께 싣는 것이다. `today`는 서버가 맡은 날과 다시 연락할 날을 판단한 날짜(KST)이고, `callers`는 줄이 가리키는 운영자의 이름이다.
 * `period`는 업체 합계를 센 기간이다. 합계가 있는 업체가 하나도 없으면 null이다.
 */
const sharedSchema = z.strictObject({
  asOf: instantTextSchema,
  today: kstDateTextSchema,
  me: positiveBigintTextSchema,
  callers: z.array(operatorCallerSchema).max(100),
  period: z.strictObject({ fromKst: kstDateTextSchema, throughKst: kstDateTextSchema }).nullable(),
  areas: z.array(eligibilityAreaSchema).max(maxOperatorCallListFirms),
});

/** 담은 업체를 차례대로 싣는다. 같은 지역과 품목의 업체는 먼저 나온 업체 뒤에 모은다. */
const operatorCallListV1ResponseSchema = sharedSchema.safeExtend({
  firms: z.array(operatorCallFirmSchema).max(maxOperatorCallListFirms),
  contactedFirms: z.array(operatorContactedFirmSchema).max(maxOperatorContactedFirms),
}).meta({ id: "OperatorCallListV1Response" });

const operatorCallSheetV1ResponseSchema = sharedSchema.safeExtend({
  firm: operatorCallFirmSchema,
  place: operatorCallListPlaceSchema.nullable(),
  // 최근 순이다.
  calls: z.array(operatorFirmCallSchema).max(maxOperatorFirmCalls),
  closestNextRank: operatorClosestNextRankSchema.nullable(),
}).meta({ id: "OperatorCallSheetV1Response" });

/** 업체마다 마지막으로 연락한 날을 함께 묻는다. 이 query가 없던 서버는 목록의 query를 읽지 않으므로 400이 아니라 무시한다. */
const operatorCallListQuerySchema = z.strictObject({
  include: z.literal("last-contacted-on").optional(),
}).meta({ id: "OperatorCallListQuery" });

const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });
const callPathSchema = z.strictObject({ callId: positiveBigintTextSchema });
const firmSegment = pathParameter("supplierPartyId");

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 다른 업체의 성적과 전화번호가 실리므로 고객 화면에 열지 않는다. */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;
const badRequest = { 400: { description: "경로·본문 형식 오류", schema: problemDetailsSchema } } as const;
const firmProblems = { ...operatorProblems, ...badRequest, 404: { description: "업체가 없음", schema: problemDetailsSchema } } as const;
const callProblems = {
  ...operatorProblems,
  ...badRequest,
  404: { description: "내가 시작한 통화가 아니거나 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 통화"];

export const operatorFirmCallV1Operations = {
  getOperatorCallList: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["call-list"] },
    operationId: "getOperatorCallList",
    implementationOwner: "server",
    summary: "연락하려고 담은 업체를 차례대로, 업체마다 합계·번호·연락 상태·맡은 사람과 함께 조회한다. 연락한 적이 있는 업체의 상태도 싣는다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorCallListQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "연락할 업체 목록", schema: operatorCallListV1ResponseSchema } },
    problemResponses: { ...operatorProblems, 400: { description: "조건 형식 오류", schema: problemDetailsSchema } },
  }),
  addOperatorCallListFirm: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["call-list", "firms", firmSegment] },
    operationId: "addOperatorCallListFirm",
    implementationOwner: "server",
    summary: "업체를 목록 끝에 담는다. 이미 담겨 있으면 그대로 성공한다. 그 업체의 지역과 품목에 고객이 있으면 확인하기 전에는 담지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: operatorSeatConfirmationSchema,
    successResponses: { 200: { description: "담았거나 담지 못한 까닭", schema: operatorCallListAddOutcomeSchema } },
    problemResponses: firmProblems,
  }),
  removeOperatorCallListFirm: defineOperation({
    method: "delete",
    versioning,
    route: { resource: "operator", segments: ["call-list", "firms", firmSegment] },
    operationId: "removeOperatorCallListFirm",
    implementationOwner: "server",
    summary: "업체를 목록에서 빼고 맡은 사람을 푼다. 담겨 있지 않으면 그대로 성공한다. 다른 운영자가 통화 중이면 빼지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "뺐거나 빼지 못한 까닭", schema: operatorCallListRemoveOutcomeSchema } },
    problemResponses: { ...operatorProblems, ...badRequest },
  }),
  setOperatorCallListOrder: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["call-list", "order"] },
    operationId: "setOperatorCallListOrder",
    implementationOwner: "server",
    summary: "담은 업체 전체의 차례를 바꾼다. 보낸 업체가 지금 담긴 업체와 다르면 저장하지 않는다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: operatorCallListOrderCommandSchema,
    successResponses: { 200: { description: "저장했거나 그사이 목록이 바뀐 것", schema: operatorCallListOrderOutcomeSchema } },
    problemResponses: { ...operatorProblems, ...badRequest },
  }),
  holdOperatorFirm: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firms", firmSegment, "holder"] },
    operationId: "holdOperatorFirm",
    implementationOwner: "server",
    summary: "업체를 내가 맡는다. 다른 운영자가 맡은 업체면 넘겨받는다. 다른 운영자가 통화 중이면 넘겨받지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "맡았거나 맡지 못한 까닭", schema: operatorFirmHoldOutcomeSchema } },
    problemResponses: firmProblems,
  }),
  getOperatorCallSheet: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", firmSegment, "call-sheet"] },
    operationId: "getOperatorCallSheet",
    implementationOwner: "server",
    summary: "업체 하나와 통화할 때 보는 것(합계, 번호, 맡은 사람, 목록에서의 자리, 지난 통화, 낙찰값과 가장 가까웠던 공고)을 조회한다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: operatorRecommendableBidsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "업체 하나의 통화 재료", schema: operatorCallSheetV1ResponseSchema } },
    problemResponses: firmProblems,
  }),
  startOperatorCall: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["firms", firmSegment, "calls"] },
    operationId: "startOperatorCall",
    implementationOwner: "server",
    summary: "업체와 통화를 시작하고, 담겨 있지 않으면 목록에 담고 내가 맡는다. 내가 앞서 끝내지 않은 통화는 결과 없이 닫는다."
      + " 다른 운영자가 통화 중이거나 맡은 업체면 시작하지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: operatorSeatConfirmationSchema,
    successResponses: { 200: { description: "시작했거나 시작하지 못한 까닭", schema: operatorCallStartOutcomeSchema } },
    problemResponses: firmProblems,
  }),
  leaveOperatorCall: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["calls", pathParameter("callId"), "leave"] },
    operationId: "leaveOperatorCall",
    implementationOwner: "server",
    summary: "결과를 남기지 않고 통화에서 나간다. 이미 끝난 통화면 그대로 성공한다.",
    tags,
    pathSchema: callPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "나감", schema: z.strictObject({ kind: z.literal("left") }).meta({ id: "OperatorCallLeaveOutcome" }) } },
    problemResponses: callProblems,
  }),
  recordOperatorCallResult: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["calls", pathParameter("callId"), "result"] },
    operationId: "recordOperatorCallResult",
    implementationOwner: "server",
    summary: "통화를 끝내고 결과, 메모, 다시 연락할 날을 한 거래로 남긴다. 결과에 따라 목록에서 빼고, 맡은 사람을 풀고, 번호를 지우거나"
      + " 전화하지 않을 업체로 표시한다.",
    tags,
    pathSchema: callPathSchema,
    querySchema: z.undefined(),
    bodySchema: recordOperatorCallResultCommandSchema,
    successResponses: { 200: { description: "남겼거나 이미 남긴 결과", schema: operatorCallRecordOutcomeSchema } },
    problemResponses: callProblems,
  }),
} as const;

export const operatorFirmCallV1OperationRegistry = createOperationRegistry([
  operatorFirmCallV1Operations.getOperatorCallList,
  operatorFirmCallV1Operations.addOperatorCallListFirm,
  operatorFirmCallV1Operations.removeOperatorCallListFirm,
  operatorFirmCallV1Operations.setOperatorCallListOrder,
  operatorFirmCallV1Operations.holdOperatorFirm,
  operatorFirmCallV1Operations.getOperatorCallSheet,
  operatorFirmCallV1Operations.startOperatorCall,
  operatorFirmCallV1Operations.leaveOperatorCall,
  operatorFirmCallV1Operations.recordOperatorCallResult,
] as const);

export type OperatorCallListQuery = z.output<typeof operatorCallListQuerySchema>;
export type OperatorCallListV1Response = z.infer<typeof operatorCallListV1ResponseSchema>;
export type OperatorCallSheetV1Response = z.infer<typeof operatorCallSheetV1ResponseSchema>;
