/** @module 책임: 확장 사이드 패널이 지금 보는 공고 하나의 기록을 읽는 operation의 semantic route·query·상태별 schema를 소유한다(#1389). */
import { z } from "zod";

import { eatBidNumberTextSchema } from "../../../atoms/eat-bid-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { myPanelNoticeV1ResponseSchema } from "./panel-notice.response";

/**
 * 덧붙일 칸이다(#1556). 배포된 확장은 응답을 strict로 읽어 모르는 칸이 하나만 있어도 멈추므로, 보낸 요청에만 싣는다. 한 값도 배열로 편다.
 * - `without-pass` 이용권이 없어도 공고 사실과 지난 낙찰을 싣고 `pass`로 이용권이 있는지 말한다. 준 값은 그대로 싣지 않는다.
 * - `my-businesses` 이 공고에 넣은 내 사업장(`enteredBusinessIds`)과 지난 낙찰을 받은 내 사업장(`pastAwards.rows[].wonBusinessId`).
 * - `recent-year` 이 사업장의 최근 1년 낙찰(`recentYear`). 공고와 상관없는 숫자라 이미 받은 사업장이면 다시 묻지 않아도 된다.
 * - `recent-year-compared-won` 최근 1년의 내 낙찰을 견준 공고에서만 센 수(`recentYear.comparedWon`). `recent-year`와 함께 보낸다(#1707).
 * - `item-label` 이 공고의 품목(`itemLabel`). 공고 목록과 상세가 보이는 원천 품목 글자다.
 */
export const MY_PANEL_NOTICE_INCLUDES = ["without-pass", "my-businesses", "recent-year", "recent-year-compared-won", "item-label"] as const;
const panelNoticeIncludeNameSchema = z.enum(MY_PANEL_NOTICE_INCLUDES);
export const myPanelNoticeIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(panelNoticeIncludeNameSchema).min(1).max(MY_PANEL_NOTICE_INCLUDES.length),
);

/** `bidNo`는 eaT 화면에서 읽은 공고번호-차수다. 정체성이 아니라 공고를 찾는 조회 키다(AGENTS 2). */
export const myPanelNoticeQuerySchema = z.strictObject({
  bidNo: eatBidNumberTextSchema,
  include: myPanelNoticeIncludeSchema.optional(),
}).meta({ id: "MyPanelNoticeQuery" });

/**
 * 값 조회(`getMyBusinessBidValue`)를 넓히지 않고 따로 둔다. 배포된 확장은 응답을 strict로 읽어 모르는 칸에서 멈추지만, 모르는 operation은 부르지
 * 않는다. 이 operation이 없는 옛 서버는 404를 내고 새 확장은 그 칸만 비운다.
 */
export const myPanelNoticeV1Operations = {
  getMyPanelNotice: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["businesses", pathParameter("businessId"), "panel-notice"] },
    operationId: "getMyPanelNotice",
    implementationOwner: "server",
    summary: "등록 사업장 하나가 eaT에서 보는 공고 하나의 기록을 조회한다. 이 학교의 같은 하한율 지난 낙찰과, 마감 뒤에는 eatbid 값,"
      + " 개찰 뒤에는 내 결과·낙찰 업체·하한미달 업체 수를 싣는다. 이용권이 없으면 그 상태만 낸다."
      + " `include`로 물으면 이용권이 없을 때의 공고 사실, 넣은 내 사업장, 최근 1년 낙찰, 품목을 함께 싣는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ businessId: positiveBigintTextSchema }),
    querySchema: myPanelNoticeQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 이용권이 없거나 공고를 못 찾았으면 그 상태를 싣는다", schema: myPanelNoticeV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "사업장 id·공고번호·`include` 형식이 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료 또는 이 계정에 등록되지 않은 사업장", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myPanelNoticeV1OperationRegistry = createOperationRegistry([myPanelNoticeV1Operations.getMyPanelNotice] as const);

export type MyPanelNoticeInclude = z.output<typeof panelNoticeIncludeNameSchema>;
export type MyPanelNoticeQuery = z.output<typeof myPanelNoticeQuerySchema>;
