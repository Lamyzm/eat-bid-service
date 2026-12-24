/**
 * @module 책임: 업체 상세 `넣은 공고` 표와 값 점 그림(`listFirmBids`)의 입력·공개 응답 — 공고 한 줄의 이 업체 값·하한선·낙찰 값·낙찰 업체,
 * 커서와 근거 — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionOrganizationSchema } from "../../../resources/procurement/organization";
import { codeReferenceSchema } from "../../../values/code-reference";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";
import { repeated } from "../../../common/repeated-query";
import { firmNoPassSchema, firmScopeSchema } from "./profile.response";
import { firmPeriodSchema, firmScopeQuerySchema } from "./scope";

/** 한 쪽의 기본 줄 수다. 표가 처음 20줄을 보이고 `더 보기`로 잇는다(06 §6.3). */
export const DEFAULT_FIRM_BIDS_LIMIT = 20;
/**
 * 한 쪽의 상한이다. 값 점 그림은 범위 안 공고 전부가 점이라 표보다 큰 쪽을 받는다. 12달 99% 업체가 5,554건 안이고(ADR 0099) 점 그림은
 * 상위 업체도 몇 쪽이면 다 받는다.
 */
export const MAX_FIRM_BIDS_LIMIT = 1_000;

/** 결과 거르기다. `awarded`는 이 업체가 낙찰한 공고만이다(표의 `낙찰만`). */
export const FIRM_BID_RESULT_FILTERS = ["all", "awarded"] as const;
export const firmBidResultFilterSchema = z.enum(FIRM_BID_RESULT_FILTERS).meta({ id: "FirmBidResultFilter" });

export const FIRM_BIDS_INCLUDES = ["collected"] as const;

/**
 * 표·점 그림의 입력이다. 보는 범위는 `getFirmProfile` 응답 `scope`의 값을 그대로 보낸다 — 기본 묶음을 여기서 다시 고르지 않는다(보내지 않은
 * 축은 거르지 않는다). 기간을 보내지 않으면 12달이다.
 *
 * 커서는 앞 쪽의 `nextCursor`(마지막 줄의 공고 id)와 그 쪽을 읽은 `build`(응답 `meta.lineage.buildId`)를 함께 보낸다. 밤 빌드가 바뀌면 줄
 * 순서가 바뀌므로 409로 처음부터 다시 읽게 한다(ADR 0099 결정 5). 같은 build라도 그 뒤에 수집한 결과가 커서의 공고를 범위 밖으로 옮겼을 수 있으면
 * 역시 409다(ADR 0140). 그 밖에 커서의 공고가 범위에 없으면 400이다.
 */
export const firmBidsQuerySchema = firmScopeQuerySchema.safeExtend({
  period: firmPeriodSchema.default("12m"),
  result: firmBidResultFilterSchema.default("all"),
  organization: positiveBigintTextSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
  build: positiveBigintTextSchema.optional(),
  limit: z.coerce.number().int().min(1).max(MAX_FIRM_BIDS_LIMIT).default(DEFAULT_FIRM_BIDS_LIMIT),
  include: repeated(z.enum(FIRM_BIDS_INCLUDES), FIRM_BIDS_INCLUDES.length).optional(),
}).meta({ id: "FirmBidsQuery" });

export type FirmBidsQuery = z.output<typeof firmBidsQuerySchema>;

/** 이 업체에게 그 공고가 어떻게 끝났는가다. 업체 회차 mart 결과 갈래 그대로다(ADR 0099 구현에서 정한 것). */
export const FIRM_BID_RESULTS = ["awarded", "above-floor", "below-floor", "not-awarded", "unknown"] as const;
export const firmBidResultSchema = z.enum(FIRM_BID_RESULTS).meta({ id: "FirmBidResult" });

/**
 * 넣은 공고 한 줄이다. 값 셋은 모두 기초금액 대비 %다(ADR 0074). 예정가격과 기초금액이 같은 것을 센 금액이 아니면 null이다.
 *
 * - `bidRate`: 이 업체 값이다. 한 공고에 여러 번 냈으면 낙찰된 값 → 원천 순위 → 명단 순번으로 고른 하나이고 `submissionCount`가 낸 수다.
 * - `dayFloorBidRate`: 개찰 뒤 하한선이다.
 * - `awardedBidRate`: 그 공고의 낙찰 값이다.
 * - `winner`: 그 공고의 낙찰 업체다. 실명이다(PDR-0027 결정 6). 낙찰 결정이 없으면 null이다.
 * - `item`: 품목이 하나로 정해진 공고만 싣는다. 아니면 null(모름)이다.
 */
export const firmBidRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: auctionOrganizationSchema,
  awardMethod: codeReferenceSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
  item: codeReferenceSchema.nullable(),
  rosterSize: nonNegativeCountSchema,
  submissionCount: nonNegativeCountSchema,
  bidRate: baseRelativeBidRateWireSchema.nullable(),
  dayFloorBidRate: baseRelativeBidRateWireSchema.nullable(),
  awardedBidRate: baseRelativeBidRateWireSchema.nullable(),
  result: firmBidResultSchema,
  winner: z.strictObject({ supplierPartyId: positiveBigintTextSchema, name: z.string().min(1).max(512).nullable() }).nullable(),
}).meta({ id: "FirmBidRow" });

/**
 * 넣은 공고 한 쪽이다. 개찰 늦은 순, 같으면 공고 id 큰 순이다. `totalCount`는 커서와 무관하게 범위를 만족하는 전체 줄 수다(AGENTS 7).
 * 근거: 산출 시각, 창, 업체 회차 mart build 계보. 활성 build가 없으면 줄이 없고 계보가 null이다.
 */
export const firmBidsReadySchema = z.strictObject({
  state: z.literal("ready"),
  scope: firmScopeSchema,
  rows: z.array(firmBidRowSchema).max(MAX_FIRM_BIDS_LIMIT),
  totalCount: nonNegativeCountSchema,
  nextCursor: positiveBigintTextSchema.nullable(),
  meta: z.strictObject({
    asOf: instantTextSchema,
    window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
    lineage: martBuildLineageSchema,
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다(ADR 0140). */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "FirmBidsReady" });

export const firmBidsV1ResponseSchema = z.discriminatedUnion("state", [firmBidsReadySchema, firmNoPassSchema])
  .meta({ id: "FirmBidsV1Response" });

export type FirmBidRowWire = z.infer<typeof firmBidRowSchema>;
export type FirmBidsV1Response = z.infer<typeof firmBidsV1ResponseSchema>;
