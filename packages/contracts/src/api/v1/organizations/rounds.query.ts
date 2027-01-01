/**
 * @module 책임: 학교의 지난 회차(`listOrganizationRounds`)와 자주 넣는 업체(`listOrganizationBidders`)가 함께 받는 기간·품목 거름과 각자의
 * 덧붙일 칸 query, 같은 품목 거름을 받는 처음 회차부터의 조회(`listOrganizationRoundHistory`) query를 소유한다(#1245, #1612).
 */
import { z } from "zod";

import { bidRateTextSchema } from "../../../atoms/decimal";
import { instantTextSchema } from "../../../atoms/instant";
import { repeated } from "../../../common/repeated-query";
import { analysisItemsQuerySchema } from "../analysis/condition-query";
import { maxOrganizationRoundPoints } from "./rounds.response";

/** 고를 수 있는 기간이다. 업체 회차 mart가 24달을 담으므로 그 안의 두 기간만 받는다. 이번 KST 달을 포함한 달 단위 창이다. */
export const ORGANIZATION_PERIODS = ["12m", "24m"] as const;
export const organizationPeriodSchema = z.enum(ORGANIZATION_PERIODS).meta({ id: "OrganizationPeriod" });

/**
 * 품목 거름이다. 분석 조건과 같은 원자·같은 뜻이다 — 원자는 OR(하나라도 붙어 있으면), `itemUnknown=include`는 고른 원자와 함께 품목 모름 회차를,
 * `only`는 품목 모름 회차만 낸다. 회차의 품목은 회차 요약의 품목 다리표로 가르므로 원자가 여럿인 공고도 잡힌다.
 */
const itemFilterFields = {
  items: analysisItemsQuerySchema.optional(),
  itemUnknown: z.enum(["include", "only"]).optional(),
} as const;

type ItemFilterQuery = { items?: readonly string[]; itemUnknown?: string };

/** `only`는 품목 모름 회차만 보겠다는 뜻이라 원자와 함께 올 수 없다 — 분석 조건의 품목 규칙과 같다. 함께 받으면 서버가 어느 한쪽을 말없이 버린다. */
function itemRule<Query extends ItemFilterQuery>(ctx: z.core.ParsePayload<Query>): void {
  if (ctx.value.itemUnknown === "only" && ctx.value.items !== undefined) {
    ctx.issues.push({ code: "custom", message: "품목 모름만 보는 요청에는 품목 원자를 함께 보내지 않습니다.", input: ctx.value, path: ["items"] });
  }
}

export const ORGANIZATION_ROUND_INCLUDES = ["points", "below-floor", "collected"] as const;

type RoundsQuery = { include?: readonly string[]; pointsLimit?: number; before?: string; around?: string };

/**
 * `pointsLimit`와 `below-floor`는 점을 물은 요청에만 뜻이 있다. 혼자 오면 무엇을 잘랐고 무엇을 판정했는지 응답이 말하지 못해 400이다. `before`는 그
 * 뒤를 빼고 `around`는 그 뒤까지 보이라는 뜻이라 함께 올 수 없다.
 */
function roundsRule<Query extends RoundsQuery>(ctx: z.core.ParsePayload<Query>): void {
  if (ctx.value.before !== undefined && ctx.value.around !== undefined) {
    ctx.issues.push({ code: "custom", message: "before와 around는 함께 보내지 않습니다.", input: ctx.value, path: ["around"] });
  }
  if (ctx.value.include?.includes("points") === true) return;
  if (ctx.value.pointsLimit !== undefined) {
    ctx.issues.push({ code: "custom", message: "pointsLimit는 include=points와 함께 보냅니다.", input: ctx.value, path: ["pointsLimit"] });
  }
  if (ctx.value.include?.includes("below-floor") === true) {
    ctx.issues.push({ code: "custom", message: "include=below-floor는 include=points와 함께 보냅니다.", input: ctx.value, path: ["include"] });
  }
}

/**
 * - `period`: 기본 24달이다.
 * - `floorRate`: 그 하한율 회차만이다(예: `90.000`). 하한율을 모르는 회차는 빠진다 — 공고 상세는 이 공고와 같은 하한율끼리 잇는다.
 * - `before`: 이 시각 전에 개찰한 회차만이다. 개찰 전 공고 상세가 이 공고의 결과를 보이지 않게 이 공고의 개찰 시각을 보낸다.
 * - `around`: 기간을 이 시각의 앞뒤로 옮긴다. 길이는 `period`가 정하고 이번 달을 넘지 않는다. 최근 시각이면 보내지 않은 요청과 같은 기간이고, 오래된
 *   공고 상세는 그 공고의 앞뒤 회차를 받는다. 회차가 상한을 넘거나 점을 고를 때는 이 시각에 가까운 회차가 먼저다.
 * - `include=points`: 최근(`around`를 보냈으면 그 시각에 가까운) `pointsLimit`(기본 12)건 줄에 명단 점을 싣는다.
 * - `include=below-floor`: 그 점마다 하한에 못 미쳤는지(`belowFloor`)를 더한다.
 * - `include=collected`: 회차가 담은 결과 수집의 범위(`meta.collected`, ADR 0141)를 더한다.
 */
export const organizationRoundsQuerySchema = z.strictObject({
  period: organizationPeriodSchema.default("24m"),
  ...itemFilterFields,
  floorRate: bidRateTextSchema.optional(),
  before: instantTextSchema.optional(),
  around: instantTextSchema.optional(),
  include: repeated(z.enum(ORGANIZATION_ROUND_INCLUDES), ORGANIZATION_ROUND_INCLUDES.length).optional(),
  pointsLimit: z.coerce.number().int().min(1).max(maxOrganizationRoundPoints).optional(),
}).check(roundsRule).check(itemRule).meta({ id: "OrganizationRoundsQuery" });

/** 기간은 받지 않는다 — 늘 처음 회차부터 지금까지다. 품목 거름은 펼친 칸에서 고른 품목의 회차만 그릴 때 쓴다. */
export const organizationRoundHistoryQuerySchema = z.strictObject(itemFilterFields).check(itemRule).meta({ id: "OrganizationRoundHistoryQuery" });

export const ORGANIZATION_BIDDER_INCLUDES = ["floor-split", "collected"] as const;

/**
 * 자주 넣는 업체의 opt-in이다. 보내지 않으면 옛 응답 그대로(지난 12달, 품목 전체)다.
 * - `include=floor-split`: 업체마다 하한 이상(낙찰 + 하한 위)·하한 미달·판정 불가 공고 수를 더한다.
 * - `include=collected`: 숫자가 담은 결과 수집의 범위(`meta.collected`, ADR 0141)를 더한다.
 */
export const organizationBiddersQuerySchema = z.strictObject({
  period: organizationPeriodSchema.optional(),
  ...itemFilterFields,
  include: repeated(z.enum(ORGANIZATION_BIDDER_INCLUDES), ORGANIZATION_BIDDER_INCLUDES.length).optional(),
}).check(itemRule).meta({ id: "OrganizationBiddersQuery" });

export type OrganizationRoundsQuery = z.output<typeof organizationRoundsQuerySchema>;
export type OrganizationRoundHistoryQuery = z.output<typeof organizationRoundHistoryQuerySchema>;
export type OrganizationBiddersQuery = z.output<typeof organizationBiddersQuerySchema>;
