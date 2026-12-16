/**
 * @module 책임: 머리 찾기 칸(`search`)의 입력과 공개 응답 — 참가제한지역·학교(구매기관)·공고번호 묶음 각 다섯 줄 — 을 소유한다(#938).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";

/** 묶음마다 싣는 줄 수 상한이다(06 §6.4 "각 5까지"). 머리 판이 한 화면에 다 들어오는 크기다. */
export const HEAD_SEARCH_GROUP_LIMIT = 5;

/**
 * 공고번호 찾기를 여는 검색어의 숫자 수 하한이다. eaT 공고번호(`E261215-706941-0`)의 날짜·일련 조각이 여섯 자리라, 그보다 짧은 숫자는 아무 공고에나
 * 걸려 줄이 뜻을 잃는다.
 */
export const HEAD_SEARCH_BID_NUMBER_MIN_DIGITS = 6;

/**
 * 검색어다. 앞뒤 공백을 걷고 두 글자부터 받는다 — 한 글자는 화면이 메뉴 이름만 거르고 서버를 부르지 않는다(#997 안 2). 문자열은 찾는 입력일 뿐이고
 * 결과는 숫자 id로 간다(AGENTS 2).
 */
export const headSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(2).max(64),
}).meta({ id: "HeadSearchQuery" });

export type HeadSearchQuery = z.output<typeof headSearchQuerySchema>;

/**
 * 학교(구매기관) 한 줄이다. `name`은 기관 코드의 가장 나중 관측 라벨이고 `area`는 그 기관의 가장 최근 공고의 공고지역(시군구)이다 — 같은 이름의
 * 학교를 가르는 단서이며 참가제한지역과는 다른 체계다(AGENTS 6). 기관 유형을 가리지 않는다(AGENTS 5).
 */
export const headSearchOrganizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  name: z.string().min(1).max(512),
  area: codeReferenceSchema.nullable(),
}).meta({ id: "HeadSearchOrganization" });

/**
 * 지금 열린 공고 한 줄이다. `auctionId`는 시도(`auction_attempt`) id이고 나머지는 오늘 목록의 가장 나중 관측이다. `deadlineAt`은 마감,
 * `openedAt`은 개찰 예정 시각이다. 공고번호는 찾는 열쇠일 뿐 정체성이 아니다(AGENTS 2·4).
 */
export const headSearchAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  displayBidNumber: z.string().min(1).max(128),
  title: z.string().min(1).max(512),
  organizationName: z.string().min(1).max(512).nullable(),
  deadlineAt: instantTextSchema.nullable(),
  openedAt: instantTextSchema.nullable(),
}).meta({ id: "HeadSearchAuction" });

/**
 * 머리 찾기 결과다. 묶음마다 다섯 줄까지이며 맞는 것이 없으면 빈 배열이다. 공고 묶음은 지금 열린 공고에서만, 검색어가 공고번호 꼴이고 숫자가 여섯 자리 이상일 때만 찾는다.
 * 업체 묶음은 없다 — 정정 요청 닫힘이 모든 이름 노출에 들어가기 전에는 업체 검색을 열지 않는다(ADR 0099 결정 7). 더할 때는 opt-in query로
 * 싣는다(#1005, 응답 key를 그냥 더하면 배포 중 옛 web이 응답을 거부한다).
 */
export const headSearchV1ResponseSchema = z.strictObject({
  areas: z.array(eligibilityAreaSchema).max(HEAD_SEARCH_GROUP_LIMIT),
  organizations: z.array(headSearchOrganizationSchema).max(HEAD_SEARCH_GROUP_LIMIT),
  auctions: z.array(headSearchAuctionSchema).max(HEAD_SEARCH_GROUP_LIMIT),
  meta: z.strictObject({ asOf: instantTextSchema }),
}).meta({ id: "HeadSearchV1Response" });

export type HeadSearchOrganizationWire = z.infer<typeof headSearchOrganizationSchema>;
export type HeadSearchAuctionWire = z.infer<typeof headSearchAuctionSchema>;
export type HeadSearchV1Response = z.infer<typeof headSearchV1ResponseSchema>;
