/**
 * @module 책임: 내가 넣은 공고의 낙찰 업체 순위(`getMyWinnerRanking`)의 공개 응답 — 센 달 구간, 넣은 공고·낙찰 업체를 아는 공고·낙찰한 업체
 * 수, 상위 업체와 고른 사업장의 순위, 달마다 누적 순위와 선 그림 수(opt-in), 고른 업체의 낙찰 공고(opt-in), 근거 — 를 소유한다(PDR-0038 결정
 * 1·9, #1242). 홈 `낙찰 1위 업체`와 결과 `가장 많이 낙찰받은 업체`가 이 응답 하나로 그린다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { collectedResultsSchema } from "../../../values/mart-lineage";
import { percentagePointDifferenceWireSchema } from "../../../values/rate";
import { auctionLedgerValueSchema } from "./auction-ledger.response";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "./business.resource";

/** 상위 업체 수다. 결과 펼침이 열두 곳, 홈 펼침이 열 곳, 홈 기본 칸이 여덟 곳을 보인다 — 가장 많은 쪽에 맞춘다. */
export const maxWinnerRankingTop = 12;
/** 누적 순위가 달마다 싣는 업체 수다. 홈 펼침의 막대 열 개다. */
export const maxWinnerRankingCumulativeTop = 10;
/** 누적 순위가 싣는 달 수다. 구간이 더 길면 마지막 24달만 싣는다 — 누적은 구간 첫 달부터 센다. */
export const maxWinnerRankingCumulativeMonths = 24;
/** 선 그림 업체 수의 상한이다. 달마다 상위 10에 든 업체와 고른 사업장을 합친 수다. */
export const maxWinnerRankingSeries = maxWinnerRankingCumulativeMonths * maxWinnerRankingCumulativeTop + maxRegisteredBusinesses;
/** 고른 업체의 낙찰 공고 수 상한이다. 넘으면 `total`이 `auctions` 수보다 크다. */
export const maxWinnerRankingAuctions = 500;

/**
 * 순위 한 줄이다.
 *
 * - `rank`: 같은 낙찰 공고 수면 같은 순위다(1, 2, 2, 4). 같은 수 안의 순서는 이름순, 그다음 업체 id순이다.
 * - `name`: 업체 id에 매달린 가장 나중 관측 라벨이다. 정체성이 아니라 표시용이고 없을 수 있다(AGENTS 2).
 * - `businessId`: 그 업체가 요청 계정의 사업장이면 그 사업장이다(화면의 `내 사업장`). 다른 계정의 고객인지는 싣지 않는다(PDR-0020 결정 2).
 *   업체 하나가 계정의 사업장 둘에 이어져 있으면 작은 id다.
 */
export const winnerRankSchema = z.strictObject({
  rank: z.number().int().min(1),
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512).nullable(),
  auctionCount: nonNegativeCountSchema,
  businessId: positiveBigintTextSchema.nullable(),
}).meta({ id: "WinnerRank" });

/** 고른 사업장 하나의 순위다. 구간에 낙찰한 공고가 없거나 원본 업체로 이어지지 않은 사업장은 `rank`가 null이고 `auctionCount`가 0이다. */
export const winnerRankingBusinessSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  linked: z.boolean(),
  rank: z.number().int().min(1).nullable(),
  auctionCount: nonNegativeCountSchema,
}).meta({ id: "WinnerRankingBusiness" });

/**
 * 달마다 누적 순위다(`include=cumulative`). `months`는 그 달까지 센 상위 업체이고 오래된 달부터다. `series`는 선 그림의 수로, 업체마다
 * `counts`가 `months`와 같은 순서의 누적 낙찰 공고 수이고 `ranks`가 그 달까지 낙찰한 업체 전체 가운데의 순위다(같은 순위 규칙, 첫 낙찰 전
 * 달은 null). 상위 10 밖에 있는 내 사업장의 달별 순위(홈 펼침의 `24위 14건`)를 화면이 셀 수 없어 서버가 낸다. 대상은 어느 달이든 상위 10에 든
 * 업체와 고른 사업장의 업체다 — 화면은 이 수만 그리고 다시 세지 않는다.
 */
export const winnerRankingCumulativeSchema = z.strictObject({
  months: z.array(z.strictObject({
    month: kstMonthTextSchema,
    top: z.array(winnerRankSchema).max(maxWinnerRankingCumulativeTop),
  })).max(maxWinnerRankingCumulativeMonths),
  series: z.array(z.strictObject({
    supplierPartyId: positiveBigintTextSchema,
    name: z.string().min(1).max(512).nullable(),
    counts: z.array(nonNegativeCountSchema).max(maxWinnerRankingCumulativeMonths),
    ranks: z.array(z.number().int().min(1).nullable()).max(maxWinnerRankingCumulativeMonths),
  })).max(maxWinnerRankingSeries),
}).meta({ id: "WinnerRankingCumulative" });

/**
 * 고른 업체가 낙찰한 내 공고 하나다(`winnerId`). 값은 결과 장부와 같은 규칙이다.
 *
 * - `title`: 공고 제목이고 `include=title`을 보낸 요청에만 있다. 제목을 모르면 null이다.
 * - `bidderCount`: 명단 줄 수다. 명단을 관측하지 못했으면 null이다.
 * - `floor`·`winning`: 하한과 낙찰 값(기초금액 대비 %·원)이다. 옮길 수 없으면 null이다.
 * - `mine`: 이 공고에 넣은 고른 사업장마다 내 값과 결과다. 화면은 낙찰 값에 가장 가까운 줄을 `내 값`으로 쓴다.
 */
export const winnerRankingAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(200).nullable(),
  }),
  itemLabel: z.string().min(1).max(512).nullable(),
  title: z.string().min(1).max(500).nullable().optional(),
  bidderCount: nonNegativeCountSchema.nullable(),
  floor: auctionLedgerValueSchema.nullable(),
  winning: auctionLedgerValueSchema.nullable(),
  mine: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    value: auctionLedgerValueSchema.nullable(),
    result: myAuctionLedgerResultSchema,
  })).min(1).max(maxRegisteredBusinesses),
}).meta({ id: "WinnerRankingAuction" });

/**
 * 고른 업체의 순위와 낙찰 공고다. 공고는 개찰 늦은 순이다. 구간에 그 업체가 낙찰한 내 공고가 없으면(기간을 바꿔 고른 업체가 사라진 경우)
 * 오류가 아니라 `rank`가 null이고 목록이 비어 있다.
 *
 * `medianAboveFloor`는 낙찰 값 − 하한(%p)의 아래쪽 가운데 값이다(결과 펼침의 `낙찰값은 하한보다 가운데 … %p 위`). 목록이 상한에서 잘려도 그 업체의
 * 낙찰 공고 전부로 세고, 하한이나 낙찰 값을 모르는 공고는 뺀다. 짝수 개면 두 가운데 중 작은 쪽(`percentile_disc(0.5)`)이다. `medianCount`가
 * 표본 수이고, 표본이 없으면 값이 null이다.
 */
export const winnerRankingWinnerSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512).nullable(),
  rank: z.number().int().min(1).nullable(),
  auctionCount: nonNegativeCountSchema,
  total: nonNegativeCountSchema,
  medianAboveFloor: percentagePointDifferenceWireSchema.nullable(),
  medianCount: nonNegativeCountSchema,
  auctions: z.array(winnerRankingAuctionSchema).max(maxWinnerRankingAuctions),
}).meta({ id: "WinnerRankingWinner" });

/**
 * 고른 사업장들(없으면 계정 전부)이 센 달 구간에 넣은 공고의 낙찰 업체 순위다.
 *
 * - 공고 단위다(PDR-0038 결정 9). 사업장 둘이 같은 공고에 넣어도 그 공고의 낙찰 업체는 한 번만 센다.
 * - 낙찰 업체는 결과 장부의 `winner`와 같은 규칙이다 — eaT 낙찰 결정이 먼저이고, 없으면 하한 위 최저를 낸 업체가 하나일 때만이다. 결과가
 *   낙찰이 아닌 공고(유찰·결과 모름·명단 대기)와 낙찰 업체를 가리지 못한 공고는 `entered`에만 든다.
 * - `entered`는 넣은 공고(결과 기간 집계의 `entered`와 같다), `awarded`는 낙찰 업체를 아는 공고, `winnerCount`는 낙찰한 서로 다른 업체 수다.
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 build. 표본 수는 `entered`·`awarded`다.
 */
export const myWinnerRankingV1ResponseSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  entered: nonNegativeCountSchema,
  awarded: nonNegativeCountSchema,
  winnerCount: nonNegativeCountSchema,
  top: z.array(winnerRankSchema).max(maxWinnerRankingTop),
  businesses: z.array(winnerRankingBusinessSchema).max(maxRegisteredBusinesses),
  cumulative: winnerRankingCumulativeSchema.optional(),
  winner: winnerRankingWinnerSchema.optional(),
  basis: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 회차 요약 활성 build다. 없으면 null이고 숫자는 모두 0이다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다. */
    collected: collectedResultsSchema.nullable().optional(),
  }),
}).meta({ id: "MyWinnerRankingV1Response" });

export type WinnerRankWire = z.output<typeof winnerRankSchema>;
export type WinnerRankingBusinessWire = z.output<typeof winnerRankingBusinessSchema>;
export type WinnerRankingCumulativeWire = z.output<typeof winnerRankingCumulativeSchema>;
export type WinnerRankingAuctionWire = z.output<typeof winnerRankingAuctionSchema>;
export type WinnerRankingWinnerWire = z.output<typeof winnerRankingWinnerSchema>;
export type MyWinnerRankingV1Response = z.output<typeof myWinnerRankingV1ResponseSchema>;
