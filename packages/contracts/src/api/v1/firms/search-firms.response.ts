/**
 * @module 책임: 업체 찾기(`searchFirms`)의 입력·공개 응답 — 이름 같은 업체 묶음과 최근 투찰 순 결과 줄, 커서, 오늘 검색 횟수와 근거 — 을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { kstDateTextSchema } from "../../../atoms/calendar";
import { repeated } from "../../../common/repeated-query";
import { auctionOrganizationSchema } from "../../../resources/procurement/organization";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { firmNoPassSchema } from "./profile.response";
import { firmSearchTextSchema } from "./scope";

/** 한 쪽의 줄 수다(06 §6.4, 100줄씩). */
export const FIRM_SEARCH_PAGE_SIZE = 100;
/**
 * 계정(principal)마다 KST 하루에 새로 시작하는 검색 횟수 상한이다(ADR 0099 결정 6의 계정당 횟수 한도). 같은 검색의 다음 쪽(`cursor`)은 세지
 * 않는다. 다 쓰면 429이고 다음 KST 날 0시에 다시 열린다. 사장님이 하루에 업체 몇십 곳을 찾아보는 쓰임을 넉넉히 덮고, 이름을 바꿔 가며
 * 업체 목록 전체를 긁는 쓰임은 막는 크기다.
 */
export const FIRM_SEARCH_DAILY_LIMIT = 100;

export const FIRM_SEARCH_INCLUDES = ["main-area", "collected"] as const;

/**
 * 검색 입력이다. `cursor`는 앞 쪽 `nextCursor`(마지막 줄의 업체 id)다. 그 업체가 결과에서 사라졌으면 400이다.
 *
 * `include=main-area`면 줄마다 주로 낸 지역(`mainArea`)과 그 근거(`meta.mainAreaLineage`)를 싣는다. 덧붙임을 요청한 쪽만 받게 하는 까닭은
 * 응답 schema가 strict라 key를 그냥 더하면 그 key를 모르는 옛 web이 응답을 계약 위반으로 읽기 때문이다(#1110). `include=collected`면 숫자가
 * 담은 결과 수집의 범위(`meta.collected`, ADR 0141)를 싣는다.
 */
export const firmSearchQuerySchema = z.strictObject({
  q: firmSearchTextSchema,
  cursor: positiveBigintTextSchema.optional(),
  include: repeated(z.enum(FIRM_SEARCH_INCLUDES), FIRM_SEARCH_INCLUDES.length).optional(),
}).meta({ id: "FirmSearchQuery" });

export type FirmSearchQuery = z.output<typeof firmSearchQuerySchema>;

/**
 * 결과 줄 하나다. 실명이다(PDR-0027 결정 6). 사업자번호·순위·점수는 싣지 않는다(06 §6.4).
 *
 * - `name`: 가장 최근 명단 줄 상호다. 이 상호가 검색어를 담아 걸렸다.
 * - `sameName`: 상호가 검색어와 똑같은 업체다(대소문자·양끝 공백 무시). 이런 줄이 결과 맨 앞에 모인다 — 화면 묶음 머리 `이름 같은 업체 N곳`.
 * - `lastBidAt`: 가장 최근 명단 줄의 개찰 시각이다.
 * - `recent`: 업체 회차 mart의 지난 12달(이번 KST 달 포함) 넣은 공고·낙찰과 자주 넣은 학교 하나다. 활성 build가 없거나 12달에 넣은 공고가
 *   없으면 0과 null이다.
 * - `mainArea`: `include=main-area`로 부를 때만 싣는다. 업체 상세 머리 `firm.mainArea`와 같은 판정(PDR-0027 결정 2)을 지난 12달에 한 값이고,
 *   정하지 못하면 null이다(AGENTS 3). 소재지가 아니다.
 */
export const firmSearchRowSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512),
  sameName: z.boolean(),
  lastBidAt: instantTextSchema.nullable(),
  recent: z.strictObject({
    auctionCount: nonNegativeCountSchema,
    wonCount: nonNegativeCountSchema,
    topOrganization: auctionOrganizationSchema.nullable(),
  }),
  mainArea: eligibilityAreaSchema.nullable().optional(),
}).meta({ id: "FirmSearchRow" });

/**
 * 검색 결과 한 쪽이다. 상호가 검색어와 똑같은 업체 먼저, 그다음 마지막 투찰 늦은 순, 같으면 업체 id 순이다 — 같은 입력에 같은 순서다.
 * `sameNameCount`·`totalCount`는 커서와 무관한 전체 수다. `quota`는 이 요청까지 센 오늘(KST) 검색 횟수다.
 */
export const firmSearchReadySchema = z.strictObject({
  state: z.literal("ready"),
  rows: z.array(firmSearchRowSchema).max(FIRM_SEARCH_PAGE_SIZE),
  sameNameCount: nonNegativeCountSchema,
  totalCount: nonNegativeCountSchema,
  nextCursor: positiveBigintTextSchema.nullable(),
  quota: z.strictObject({ day: kstDateTextSchema, used: nonNegativeCountSchema, limit: nonNegativeCountSchema }),
  meta: z.strictObject({
    asOf: instantTextSchema,
    lineage: martBuildLineageSchema,
    /** `include=main-area`로 부를 때만 싣는 주로 낸 지역의 참가제한지역 회차 mart build 계보다. */
    mainAreaLineage: martBuildLineageSchema.optional(),
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다(ADR 0141). */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "FirmSearchReady" });

export const firmSearchV1ResponseSchema = z.discriminatedUnion("state", [firmSearchReadySchema, firmNoPassSchema])
  .meta({ id: "FirmSearchV1Response" });

export type FirmSearchRowWire = z.infer<typeof firmSearchRowSchema>;
export type FirmSearchV1Response = z.infer<typeof firmSearchV1ResponseSchema>;
