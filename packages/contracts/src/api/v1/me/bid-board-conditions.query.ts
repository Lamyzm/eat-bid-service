/**
 * @module 책임: 넣을 공고 목록·조건 건수·바뀐 줄 세 operation이 함께 받는 조건(사업장·참가제한지역·품목·찾기·마감 칩) query 조각을 소유한다.
 *
 * 세 operation이 조건을 따로 적으면 조건 판의 숫자와 목록의 줄, 끼워 넣는 새 줄이 서로 다른 집합을 말한다. 그래서 조건은 여기 한 곳에서만
 * 만들고 각 operation은 이 object를 넓혀 쓴다(AGENTS 16).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { eligibilityAreaFilterSchema, itemsFilterSchema, itemUnknownFilterSchema } from "../auctions/list-open-auctions.query";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 마감 칩이다. 오늘(KST 오늘 안), 사흘(오늘 포함 KST 사흘), 이레, 30일(목록 창 전체)이다. 시간 수가 아니라 KST 달력 날짜로 자른다 —
 * 밤 9시에 본 `오늘`이 UTC로 하루 밀리면 안 된다.
 */
export const BID_BOARD_DUES = ["today", "3d", "7d", "30d"] as const;
export const bidBoardDueSchema = z.enum(BID_BOARD_DUES).meta({ id: "BidBoardDue" });

/**
 * 내 사업장 조건이다. 값은 등록 사업장 id(`registered_business`)이고 업체(`SupplierParty`) id가 아니다 — 고객 화면에서 둘은 다른 것이라
 * 이름에 `firm`을 쓰지 않는다. 모든 값이 요청 계정의 활성 등록 사업장이어야 하며 하나라도 아니면 서버가 403이다(화면이 가린 값을 믿지
 * 않는다). query string은 값 하나와 여럿을 구분하지 못해 파싱 직전에 배열로 편다.
 */
export const bidBoardBusinessFilterSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxRegisteredBusinesses),
);

/** 학교·기관 이름, 공고 제목, 공고번호 안의 부분일치다. 열린 공고 목록의 찾기와 같은 술어를 쓴다. */
export const bidBoardSearchSchema = z.string().min(1).max(100);

/**
 * 넣을 공고의 조건 묶음이다. 지역은 계정 사업장의 지역 안에서만 좁힌다 — 사업장 지역 밖의 참가제한지역을 보내도 목록이 넓어지지 않는다
 * (화면이 보낸 지역으로 남의 시장을 펼치지 않는다, PDR-0001).
 */
export const bidBoardConditionQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  eligibilityAreaId: eligibilityAreaFilterSchema.optional(),
  items: itemsFilterSchema.optional(),
  itemUnknown: itemUnknownFilterSchema.optional(),
  q: bidBoardSearchSchema.optional(),
  due: bidBoardDueSchema.optional(),
}).meta({ id: "BidBoardConditionQuery" });

export type BidBoardConditionQuery = z.output<typeof bidBoardConditionQuerySchema>;
export type BidBoardDue = z.infer<typeof bidBoardDueSchema>;
