/** @module 책임: v1 분석 조회들이 함께 받는 조건 query의 필드·짝 규칙과 조회별 query schema를 소유한다. */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { baseRelativeBidRateTextSchema, bidRateTextSchema, canonicalMoneyAmountSchema, observedBidRateTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { analysisDateBasisSchema, analysisRateBasisSchema, analysisRegionSchemeSchema } from "./filter.resource";
import { analysisHistoryPopulationSchema } from "./history.resource";

/**
 * 기간 상한이다. 사용자는 5년까지 좁혀 보고 싶어 하므로 달 수가 아니라 날 수로 닫는다 — 달로 닫으면
 * 월 중간을 고른 요청이 상한 계산에서 한 달씩 흔들린다. 윤년을 포함한 5년이 1,827일이라 여유를 둔다.
 */
const MAX_PERIOD_DAYS = 1_900;

type AnalysisConditionQuery = {
  organizationId: string;
  excludeAttemptId?: string;
  from: string;
  to: string;
  dateBasis: z.infer<typeof analysisDateBasisSchema>;
  comparisonScope: "national" | "region";
  comparisonRegionScheme?: z.infer<typeof analysisRegionSchemeSchema>;
  comparisonRegionCodeValueId?: string;
  floorRate: string;
  awardMethodCodeValueId: string;
  listCountMin?: number;
  listCountMax?: number;
  items?: readonly z.infer<typeof auctionItemAtomSchema>[];
  itemUnknown?: "include" | "only";
  overlayOrganizationIds?: readonly string[];
  baseAmountNear?: string;
};

function reject(
  ctx: z.core.ParsePayload<AnalysisConditionQuery>,
  path: string,
  message: string,
): void {
  ctx.issues.push({ code: "custom", message, input: ctx.value, path: [path] });
}

/**
 * `YYYY-MM-DD`를 달력일 번호로 바꾼다. 기간 길이를 세는 데만 쓰므로 기준점이 어디든 상관없고 차이만
 * 맞으면 된다.
 *
 * `Date`도 `Temporal`도 쓰지 않는 이유는 이 파일이 portable 계약 그래프이기 때문이다 — 브라우저로 가는
 * 그래프에 시간 구현체를 섞지 않는다(AGENTS 17). 윤년은 3월을 해의 시작으로 옮겨 2월 29일을 해의 마지막
 * 날로 만드는 잘 알려진 셈법으로 처리한다. 월 단위로 세지 않는 이유는 월 중간을 고른 요청이 상한 계산에서
 * 한 달씩 흔들리기 때문이다.
 */
function dayOrdinal(date: string): number {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const shiftedYear = month <= 2 ? year - 1 : year;
  const era = Math.floor(shiftedYear / 400);
  const yearOfEra = shiftedYear - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra;
}

/** 양끝 포함 기간의 날 수다. 하한선 자리 조회(`floor-lines.operations`)가 같은 셈법으로 기간 상한을 닫는다. */
export function analysisPeriodDayCount(from: string, to: string): number {
  return dayOrdinal(to) - dayOrdinal(from) + 1;
}

/**
 * 비교 모집단과 그 축의 짝이다. 전국은 지역을 갖지 않고, 지역은 **체계와 코드값을 함께** 가져야 한다.
 *
 * 체계를 따로 받는 이유는 eaT 공고지역의 시도와 시군구가 **서로 다른 code scheme**이기 때문이다.
 * 코드값 id만 받으면 같은 숫자가 어느 체계의 구역인지 말하지 않고, 그 순간 화면이 다른 체계의 지역을
 * 이 조회의 지역으로 읽는다(AGENTS 6, ADR 0035).
 */
function comparisonAxisRule<Query extends AnalysisConditionQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { comparisonScope, comparisonRegionScheme, comparisonRegionCodeValueId } = ctx.value;
  if (comparisonScope === "national") {
    if (comparisonRegionScheme !== undefined) reject(ctx, "comparisonRegionScheme", "전국 비교는 지역 축을 갖지 않습니다.");
    if (comparisonRegionCodeValueId !== undefined) reject(ctx, "comparisonRegionCodeValueId", "전국 비교는 지역 축을 갖지 않습니다.");
    return;
  }
  if (comparisonRegionScheme === undefined) reject(ctx, "comparisonRegionScheme", "지역 비교는 코드 체계를 함께 지정해야 합니다.");
  if (comparisonRegionCodeValueId === undefined) reject(ctx, "comparisonRegionCodeValueId", "지역 비교는 지역 코드값을 함께 지정해야 합니다.");
}

/** 기간은 양끝 포함 KST 달력일이고 역전될 수 없다. 상한이 있어야 응답 크기와 DB 스캔 행 수가 닫힌다. */
function periodRule<Query extends AnalysisConditionQuery>(ctx: z.core.ParsePayload<Query>): void {
  const days = dayOrdinal(ctx.value.to) - dayOrdinal(ctx.value.from);
  if (days < 0) reject(ctx, "to", "기간은 시간순이어야 합니다.");
  else if (days + 1 > MAX_PERIOD_DAYS) reject(ctx, "to", `기간은 ${MAX_PERIOD_DAYS}일을 넘을 수 없습니다.`);
}

/**
 * 명단 범위는 양끝 포함이고 한쪽 null은 그쪽 제한 없음이다. `0~0`은 전체와 다르다 — 명단이 0인 판만
 * 보겠다는 뜻이라 조건을 안 건 것과 같은 수가 나오면 안 된다(PDR-0006).
 */
function listCountRule<Query extends AnalysisConditionQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { listCountMin, listCountMax } = ctx.value;
  if (listCountMin === undefined || listCountMax === undefined) return;
  if (listCountMin > listCountMax) reject(ctx, "listCountMax", "명단 범위는 최소가 최대보다 클 수 없습니다.");
}

/**
 * `only`는 품목을 말하지 않은 회차만 보겠다는 뜻이라 원자와 함께 올 수 없다. 둘을 함께 받으면 서버가
 * "고른 원자" 아니면 "미확인"을 골라야 하고, 어느 쪽을 골라도 화면이 말한 조건과 다른 집합이 나온다.
 */
function itemRule<Query extends AnalysisConditionQuery>(ctx: z.core.ParsePayload<Query>): void {
  if (ctx.value.itemUnknown === "only" && ctx.value.items !== undefined) {
    reject(ctx, "items", "품목 미확인만 보는 요청에는 품목 원자를 함께 지정할 수 없습니다.");
  }
}

/**
 * 명단 경계는 query 문자열로 온다. 응답 쪽 개수 atom은 이미 JSON 정수라 그대로 쓰면 `listCountMin=12`가
 * 형식 오류로 튕긴다(2026-09-18 dev 실측). 범위는 응답 atom과 같은 PostgreSQL integer 범위로 닫는다.
 */
const listCountQuerySchema = z.coerce.number().int().nonnegative().max(2_147_483_647);

/**
 * 품목 원자 목록이다. query string은 값 하나와 값 여럿을 구분하지 못하므로 파싱 직전에 한 번만 배열로
 * 편다 — 오늘 화면의 `itemsFilterSchema`와 같은 이유, 같은 형태다.
 */
export const analysisItemsQuerySchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(auctionItemAtomSchema).min(1).max(AUCTION_ITEM_ATOMS.length),
);

const analysisIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.literal("item-reading")).length(1),
);

/** 분포만 요약(`summary`)을 더 받는다. */
const ANALYSIS_DISTRIBUTION_INCLUDES = ["summary", "item-reading"] as const;
const analysisDistributionIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(ANALYSIS_DISTRIBUTION_INCLUDES)).min(1).max(ANALYSIS_DISTRIBUTION_INCLUDES.length),
);

/**
 * 시간축 조회와 조건 선택지 조회가 **같은 코호트**를 말하려면 같은 조건을 받아야 한다. 한쪽에만 있는
 * 축이 생기는 순간 조건 막대의 건수와 그림의 표본 수가 서로 다른 집합을 세게 된다. 그래서 공통 필드는
 * 여기 한 번만 선언하고 분석 조회의 schema가 나눠 쓴다.
 */
const analysisConditionFields = {
  organizationId: positiveBigintTextSchema,
  // 지금 보고 있는 공고의 회차다. 두 집단 모두에서 뺀다 — 자기 자신을 비교군에 넣으면 그 점이 자기
  // 분포를 만든다(PDR-0006).
  excludeAttemptId: positiveBigintTextSchema.optional(),
  from: kstDateTextSchema,
  to: kstDateTextSchema,
  dateBasis: analysisDateBasisSchema,
  comparisonScope: z.enum(["national", "region"]),
  comparisonRegionScheme: analysisRegionSchemeSchema.optional(),
  comparisonRegionCodeValueId: positiveBigintTextSchema.optional(),
  // 하한율은 정의상 0~100이라 관측 사정률과 다른 atom을 쓴다. 미확인 값을 90으로 추정하지 않는다.
  floorRate: bidRateTextSchema,
  awardMethodCodeValueId: positiveBigintTextSchema,
  listCountMin: listCountQuerySchema.optional(),
  listCountMax: listCountQuerySchema.optional(),
  // 품목은 기관·비교군·겹쳐 찍은 기관에 같게 걸린다(PDR-0007). 값은 오늘 화면과 같은 원자다.
  items: analysisItemsQuerySchema.optional(),
  /**
   * 품목을 말하지 않은 회차를 어떻게 다룰지다. `include`는 고른 원자와 **함께**, `only`는 그것만이다.
   * 둘 다 없으면 원자 조건만 걸린다. 전체(조건 없음)는 `items`도 이 값도 없는 상태다.
   */
  itemUnknown: z.enum(["include", "only"]).optional(),
  /**
   * 더할 것이다. `item-reading`이면 공고 글에서 읽어 낸 품목(ADR 0138)도 품목 조건과 품목별 건수에 쓰고, 이력은 줄마다 그 품목을 싣는다. 이때 `품목
   * 미확인`은 eaT 품목도 읽어 낸 품목도 없는 회차다. 보내지 않으면 eaT가 준 품목만 본다. 기관과 비교군에 같게 걸린다. 한 값도 배열로 편다.
   */
  include: analysisIncludeSchema.optional(),
  /**
   * 겹쳐 찍을 기관이다. 값 하나와 값 여럿을 query string이 구분하지 못하므로 품목과 같은 방식으로 한 번만
   * 배열로 편다. 모집단을 바꾸지 않으므로 이 값이 달라져도 표본 수는 그대로다.
   */
  overlayOrganizationIds: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(positiveBigintTextSchema).min(1).max(6),
  ).optional(),
  /**
   * 기초금액 비슷한 공고만 본다. 값은 조건의 **기준 기초금액**이고(공고 상세면 그 공고의 기초금액) 범위는 그 0.5배~2배, 양끝
   * 포함이다 — 참가제한지역 낙찰 점(`listAreaAwardPoints`)과 같은 계산 함수로 셈해, 두 판이 같은 말에 같은 공고를 세게 한다. 기관과
   * 비교군에 같게 걸리고 모든 분석 조회의 건수가 이 범위를 지난다. 적용한 범위는 보낸 경우에만 시간축(`meta.effectiveFilter`)과
   * 분포·달마다 값(`meta.baseAmountRange`)이 되돌린다. 조건 선택지와 이력은 응답에 조건을 싣지 않으므로 되돌리지 않는다.
   */
  baseAmountNear: canonicalMoneyAmountSchema.optional(),
} as const;

/**
 * 값 축이다. `assessment`(기본)는 예정가격 대비 낙찰 사정률, `base`는 기초금액 대비 낙찰률이다. 행마다 값 이름이 `assessmentRate`로
 * 박힌 시간축·이력은 이 칸을 받지 않는다 — 기초금액 대비 값을 그 이름으로 내면 분모가 다른 수를 같은 칸에서 비교하게 된다.
 * 기초금액 축에서 값이 없는 회차(예정가격을 모르는 회차)는 그 축의 모집단에서 빠지고 응답의 전체 수도 그만큼 준다.
 */
const analysisRateBasisFields = {
  rateBasis: analysisRateBasisSchema.optional(),
} as const;

const analysisTimeSeriesQuerySchema = z.strictObject(analysisConditionFields)
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule);

/**
 * 조건 선택지는 화면의 판 하나가 열릴 때만 그 판의 것을 묻는다(#1011). 세 조회 모두 같은 조건과 값 축을 받는다 — 건수만 내는
 * 조회라 값 축을 받아도 이름이 거짓말하지 않고, 기초금액 축 분포 옆의 "바꾸면 몇 건"이 같은 모집단을 센다.
 */
const analysisOptionsConditionFields = {
  ...analysisConditionFields,
  ...analysisRateBasisFields,
} as const;

/** 지역 선택지는 `sido`를 더 받는다. 그 시도 안의 시군구를 함께 내라는 뜻이며, 없으면 시군구를 세지 않는다. */
const analysisRegionOptionsQuerySchema = z.strictObject({
  ...analysisOptionsConditionFields,
  sido: positiveBigintTextSchema.optional(),
})
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule);

/** 품목 선택지는 조건만 받는다. */
const analysisItemOptionsQuerySchema = z.strictObject(analysisOptionsConditionFields)
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule);

/**
 * 기관 선택지는 고른 지역 안에서 기관 이름을 좁히는 `organizationQuery`를 더 받는다. 검색어가 `strpos`인 이유는 오늘 화면과
 * 같다 — 사용자 입력에 `like` 메타문자를 열지 않는다.
 */
const analysisOrganizationOptionsQuerySchema = z.strictObject({
  ...analysisOptionsConditionFields,
  organizationQuery: z.string().trim().min(1).max(64).optional(),
})
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule);

/** 이력 한 페이지의 기본·상한 행 수다. 상한은 점 조회 관례(`limit ≤ 200`)와 같다. */
const HISTORY_DEFAULT_LIMIT = 50;
const HISTORY_MAX_LIMIT = 200;

/**
 * 전체 개찰 이력은 같은 조건에 **집단 하나와 페이지 위치**만 더 받는다. 조건을 따로 두면 표의 행과 그림의
 * 표본이 서로 다른 집합이 된다. `expectedBuildId`는 첫 응답의 build를 되돌려 보내는 자리다 — 페이지 사이에
 * build가 바뀌면 같은 회차가 두 번 나오거나 빠진다.
 */
const analysisHistoryQuerySchema = z.strictObject({
  ...analysisConditionFields,
  population: analysisHistoryPopulationSchema,
  /** 앞 페이지 마지막 줄의 회차 id다. 그 회차의 날짜를 서버가 같은 build에서 읽어 다음 위치를 정한다. */
  cursor: positiveBigintTextSchema.optional(),
  limit: z.coerce.number().int().min(1).max(HISTORY_MAX_LIMIT).default(HISTORY_DEFAULT_LIMIT),
  expectedBuildId: positiveBigintTextSchema.optional(),
})
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule)
  .check((ctx) => {
    // 커서는 어느 build의 줄인지를 함께 말해야 뜻이 있다. build 없이 온 커서는 다른 build에서 엉뚱한 자리를 가리킨다.
    if (ctx.value.cursor !== undefined && ctx.value.expectedBuildId === undefined) {
      ctx.issues.push({ code: "custom", input: ctx.value, path: ["expectedBuildId"], message: "cursor는 첫 응답의 buildId와 함께 지정해야 합니다." });
    }
  });

type AnalysisDistributionSummaryQuery = {
  rateBasis?: "assessment" | "base";
  include?: readonly string[];
  below?: string;
};

/**
 * 비교 기준 값(`below`)은 요약을 켤 때만 뜻이 있고, 자릿수가 값 축과 같아야 한다 — 사정률은 소수 셋째, 기초금액 대비는 넷째다.
 * 다른 자릿수를 받으면 화면이 다른 축의 값을 기준으로 보낸 것이고, 그 비교는 맞는 수처럼 보이는 틀린 수를 낸다.
 */
function belowRule<Query extends AnalysisDistributionSummaryQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { below, include, rateBasis } = ctx.value;
  if (below === undefined) return;
  const issue = (message: string) => ctx.issues.push({ code: "custom", message, input: ctx.value, path: ["below"] });
  if (include?.includes("summary") !== true) issue("below는 include=summary와 함께 지정해야 합니다.");
  const digits = below.split(".")[1]?.length ?? 0;
  if (rateBasis === "base" ? digits !== 4 : digits !== 3) issue("below의 소수 자릿수가 값 축과 맞지 않습니다.");
}

/**
 * 분포는 같은 조건에 값 축과 **요약**을 더 받는다. `include=summary`면 집단마다 가운데 값과 `below`보다 낮은 회차 수를 함께
 * 낸다. 가운데 값은 실제로 관측된 값 하나(`percentile_disc`)라 두 값 사이를 지어내지 않는다.
 */
const analysisDistributionQuerySchema = z.strictObject({
  ...analysisConditionFields,
  ...analysisRateBasisFields,
  include: analysisDistributionIncludeSchema.optional(),
  below: z.union([observedBidRateTextSchema, baseRelativeBidRateTextSchema]).optional(),
})
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule)
  .check(belowRule);

/** 달마다 값은 분포와 같은 조건·같은 값 축을 받는다. 요약은 달마다 늘 싣는다. */
const analysisMonthlyQuerySchema = z.strictObject({
  ...analysisConditionFields,
  ...analysisRateBasisFields,
})
  .check(comparisonAxisRule)
  .check(periodRule)
  .check(listCountRule)
  .check(itemRule);

export {
  analysisDistributionQuerySchema,
  analysisHistoryQuerySchema,
  analysisItemOptionsQuerySchema,
  analysisMonthlyQuerySchema,
  analysisOrganizationOptionsQuerySchema,
  analysisRegionOptionsQuerySchema,
  analysisTimeSeriesQuerySchema,
};

export type AnalysisTimeSeriesQuery = z.infer<typeof analysisTimeSeriesQuerySchema>;
export type AnalysisRegionOptionsQuery = z.infer<typeof analysisRegionOptionsQuerySchema>;
export type AnalysisItemOptionsQuery = z.infer<typeof analysisItemOptionsQuerySchema>;
export type AnalysisOrganizationOptionsQuery = z.infer<typeof analysisOrganizationOptionsQuerySchema>;
export type AnalysisHistoryQuery = z.infer<typeof analysisHistoryQuerySchema>;
