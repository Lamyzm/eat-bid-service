/**
 * @module 책임: 결과 공고 목록(`listMyResultAuctions`)의 공개 응답 — 고른 사업장들이 넣은 공고를 공고 한 줄로 편 쪽(공고 결과·대표 내 값·방식 넷의
 * 대표 값·사업장마다 기록), 공고 단위 결과 건수와 방식 넷의 비교 건수(opt-in), 쪽에 든 날의 날짜별 수, 근거 — 를 소유한다(PDR-0038 결정 9, #1244).
 *
 * 결과 화면 `넣은 공고`·`그달 낙찰`의 낙찰한 공고·`eatbid 값이었다면 낙찰`의 결과가 달라진 공고·`아깝게 놓친 공고`의 카드가 이 목록을 쓴다. 계정
 * 장부(`getMyAuctionLedger`)는 한 줄이 공고 × 사업장이고 한 달씩이라 결과 화면의 공고 단위 거름·건수·기간을 낼 수 없어 따로 둔다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { bidRateWireSchema } from "../../../values/rate";
import { auctionLedgerValueSchema } from "./auction-ledger.response";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "./business.resource";
import { VALUE_METHODS, valueMethodSchema } from "./value-method-wins.response";

/** 한 쪽의 공고 수다. */
export const resultAuctionsPageSize = 120;
/** `ids`로 한 번에 다시 읽는 공고 수의 상한이다. 점 그림에서 옆 공고를 미리 읽을 만큼이다. */
export const maxResultAuctionIds = 120;

/**
 * 방식 하나의 값이다. 장부 `include=replay`·값 방식 집계와 같은 재생 값과 재생 낙찰(`won`)이고, `belowFloor`는 그 값이 이 공고 하한(`floor`)
 * 아래인지다(하한을 모르면 null). 방식 값이 없으면 null이다 — 선정 값과 달리 방식 줄이 없으면 B0로 물러서지 않는다.
 */
export const resultAuctionMethodValueSchema = z.strictObject({
  value: auctionLedgerValueSchema,
  won: z.boolean(),
  belowFloor: z.boolean().nullable(),
}).nullable();

/** 방식 넷의 값이다. `selected`는 그 달 업체마다 고른 방식(화면 이름 `eatbid 추천`)이다. */
export const resultAuctionMethodsSchema = z.strictObject({
  selected: resultAuctionMethodValueSchema,
  k2: resultAuctionMethodValueSchema,
  b0: resultAuctionMethodValueSchema,
  v6: resultAuctionMethodValueSchema,
}).meta({ id: "ResultAuctionMethods" });

/**
 * 공고 한 줄이다. 한 공고의 사업장 기록은 늘 이 한 줄 안에 있어 쪽 경계에서 갈리지 않는다.
 *
 * - `result`는 공고 결과다: 낙찰 > 하한 위 > 하한미달, 셋이 없으면 유찰 > 명단 대기 > 결과 모름(결과 기간 집계와 같은 셈).
 * - `own`과 `methods`의 방식마다 값은 같은 대표 값 규칙으로 고른다: 낙찰인 값 가운데 가장 낮은 값 → 하한 위 값 가운데 가장 낮은 값 → 하한미달
 *   값 가운데 가장 높은 값 → 하한과 견줄 수 없는 값 가운데 가장 낮은 값. 그래서 하한 위 값이 따로 있으면 하한미달 값이 대표가 되지 않는다.
 *   방식 대표 값의 금액은 값 방식 집계의 금액과 같다(낙찰인 값이 여럿이면 가장 낮은 값).
 * - `bidderCount`는 명단 줄 수이고, 명단을 관측하지 못했으면 0이 아니라 null이다. `floor`·`winning`은 장부와 같은 값이고 옮길 수 없거나 결과가
 *   낙찰이 아니면 null이다. `winner`는 장부 `winner`와 같은 규칙이고 가리지 못하면 null이다.
 * - `title`은 공고 제목이고 `include=title`을 보낸 요청에만 있다. 제목을 모르면 null이다.
 * - `mine`은 이 공고에 넣은 고른 사업장마다이고 낙찰값에 가까운 순이다(낙찰값을 모르면 사업장 id 작은 순).
 */
export const resultAuctionRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(200).nullable(),
  }),
  itemLabel: z.string().min(1).max(512).nullable(),
  title: z.string().min(1).max(500).nullable().optional(),
  bidderCount: nonNegativeCountSchema.nullable(),
  baseAmount: moneyWireSchema,
  floorRate: bidRateWireSchema.nullable(),
  floor: auctionLedgerValueSchema.nullable(),
  winning: auctionLedgerValueSchema.nullable(),
  winner: z.strictObject({ supplierPartyId: positiveBigintTextSchema, name: z.string().min(1).max(512).nullable() }).nullable(),
  result: myAuctionLedgerResultSchema,
  own: auctionLedgerValueSchema.nullable(),
  methods: resultAuctionMethodsSchema,
  mine: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    value: auctionLedgerValueSchema.nullable(),
    result: myAuctionLedgerResultSchema,
    methods: resultAuctionMethodsSchema,
  })).min(1).max(maxRegisteredBusinesses),
}).meta({ id: "ResultAuctionRow" });

/** 공고 단위 결과 건수다. 여섯 갈래의 합이 `total`이다. */
export const resultAuctionCountsSchema = z.strictObject({
  total: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  aboveFloor: nonNegativeCountSchema,
  belowFloor: nonNegativeCountSchema,
  failed: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
  rosterPending: nonNegativeCountSchema,
}).meta({ id: "ResultAuctionCounts" });

/**
 * 방식 하나로 견준 결과 건수다. `compared`는 내 사업장 줄 가운데 하나라도 그 방식 값이 있는 공고이고, 그 안에서 `replayOnly`는 그 방식 값이었다면
 * 낙찰인데 실제로는 낙찰하지 못한 공고, `mineOnly`는 실제로 낙찰했는데 그 방식 값이었다면 낙찰이 아닌 공고, `both`는 둘 다 낙찰인 공고다.
 * `replayOnly + mineOnly`가 화면의 `결과가 달라진 공고`이고 `compare=differs`가 고르는 공고다. 같은 구간이면 값 방식 집계의
 * `replayWonMissed`·`won`·`replayWon`과 맞는다(`replayOnly` = `replayWonMissed`, `both` = `replayWon − replayWonMissed`).
 */
export const resultAuctionCompareSchema = z.strictObject({
  method: valueMethodSchema,
  compared: nonNegativeCountSchema,
  replayOnly: nonNegativeCountSchema,
  mineOnly: nonNegativeCountSchema,
  both: nonNegativeCountSchema,
}).meta({ id: "ResultAuctionCompare" });

/**
 * 계정의 고른 사업장들이 센 달 구간에 넣은 공고 한 쪽이다.
 *
 * - `rows`는 개찰 늦은 순(같은 시각이면 공고 id 큰 순) 쪽이고 `nextCursor`는 이 쪽 마지막 공고 id다. 마지막 쪽이면 null이다.
 * - `counts`·`compare`는 `include=counts`를 보낸 요청에만 있다. 사업장·찾기 조건을 따르고 결과·비교 거름은 따르지 않는다 — 거름 칩은 고르기
 *   전의 갈래별 수다. `compare`는 방식 넷을 늘 같은 순서로 싣는다.
 * - `days`는 이 쪽에 든 날마다 거름을 따른 그날 전체 공고 수와 그중 낙찰 수다(쪽 경계에서 갈린 날도 그날 전체를 센다). 늦은 날부터다.
 * - `ids`로 다시 읽으면 쪽이 없다 — `days`가 비고 `nextCursor`가 null이다.
 * - 이용권과 상관없이 같다(PDR-0038 결정 4). 싣는 값은 개찰한 공고의 내 기록, 지난 공고의 eatbid 값, 명단에 나온 낙찰 업체뿐이고 개찰 전
 *   공고는 싣지 않는다.
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 build, 재생 성적 build. 표본 수는 `counts`·`compare`다.
 */
export const myResultAuctionsV1ResponseSchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  counts: resultAuctionCountsSchema.optional(),
  compare: z.array(resultAuctionCompareSchema).length(VALUE_METHODS.length).optional(),
  rows: z.array(resultAuctionRowSchema).max(resultAuctionsPageSize),
  days: z.array(z.strictObject({ day: kstDateTextSchema, auctions: nonNegativeCountSchema, won: nonNegativeCountSchema })).max(resultAuctionsPageSize),
  nextCursor: positiveBigintTextSchema.nullable(),
  basis: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 회차 요약 활성 build다. 없으면 null이고 줄이 없다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 성적 build가 없거나 값을 물을 공고가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
}).meta({ id: "MyResultAuctionsV1Response" });

export type ResultAuctionMethodsWire = z.output<typeof resultAuctionMethodsSchema>;
export type ResultAuctionRowWire = z.output<typeof resultAuctionRowSchema>;
export type ResultAuctionCountsWire = z.output<typeof resultAuctionCountsSchema>;
export type ResultAuctionCompareWire = z.output<typeof resultAuctionCompareSchema>;
export type MyResultAuctionsV1Response = z.output<typeof myResultAuctionsV1ResponseSchema>;
