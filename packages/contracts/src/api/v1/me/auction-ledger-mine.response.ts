/**
 * @module 책임: 계정 단위 공고 장부(결과 화면 `내 공고`)의 공개 응답 — 달 칩·결과 칩 건수·쪽 줄·근거 — 와 줄마다의 결과 말 union을 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { collectedAfterBuildSchema } from "../../../values/mart-lineage";
import { auctionLedgerRowSchema } from "./auction-ledger.response";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 줄 하나의 결과 말이다. 화면은 이 값만 그린다 — 문자열이나 다른 칸으로 다시 판정하지 않는다.
 * - `won` 이 사업장이 낙찰, `above-floor` 하한 위였지만 낙찰이 아님, `below-floor` 하한 아래, `failed` 유찰.
 * - `unknown` 결과를 가릴 수 없음(하한율 미관측, 단독입찰 처리 방법 모름 등). 유효한 상태다(AGENTS 3).
 * - `roster-pending` 확장이 이 사업장의 투찰을 관측했지만 개찰 명단을 아직 받지 못함. 명단이 들어오면 다른 말로 바뀐다.
 */
export const MY_AUCTION_LEDGER_RESULTS = ["won", "above-floor", "below-floor", "failed", "unknown", "roster-pending"] as const;
export const myAuctionLedgerResultSchema = z.enum(MY_AUCTION_LEDGER_RESULTS).meta({ id: "MyAuctionLedgerResult" });

/** 장부 줄에 결과 말을 더한 것이다. 줄 꼴은 사업장별·기관별 장부와 같은 family라 같은 공고가 화면마다 같은 값이다. */
export const myAuctionLedgerRowSchema = auctionLedgerRowSchema.safeExtend({
  result: myAuctionLedgerResultSchema,
}).meta({ id: "MyAuctionLedgerRow" });

/** 한 쪽의 줄 수다. 성수기 한 달 계정 10곳이 수백 줄이라 쪽으로 끊는다(04-results §4.2). */
export const myAuctionLedgerPageSize = 100;

/** 달 칩이 싣는 달 수다(이번 KST 달 포함 지난 12달). */
export const myAuctionLedgerChipMonths = 12;

/**
 * 고른 달의 결과 칩 건수다. 사업장·찾기 조건은 따르고 결과 조건은 따르지 않는다 — 칩은 결과를 고르기 전의 갈래별 수다. 여섯 갈래의
 * 합이 `total`이다.
 */
export const myAuctionLedgerSummarySchema = z.strictObject({
  total: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  aboveFloor: nonNegativeCountSchema,
  belowFloor: nonNegativeCountSchema,
  failed: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
  rosterPending: nonNegativeCountSchema,
}).meta({ id: "MyAuctionLedgerSummary" });

/** 개찰 전 줄을 싣는 상한이다. 개찰 가까운 순으로 자르므로 오늘·내일 줄이 먼저 실린다. */
export const myAuctionLedgerBeforeOpeningMaxRows = 100;

/**
 * 이번 달 아직 개찰하지 않은 내 투찰이다(`include=before-opening`, #1113). 확장이 넣은 금액을 관측한 회차 중 예정 개찰 시각이 지금 뒤인
 * 공고 × 사업장이다.
 *
 * - 결과 말 union과 섞지 않는다 — 결과가 아직 없는 줄이라 `result`를 싣지 않는 장부 줄 꼴이고, `summary`의 갈래 수에도 들지 않는다.
 * - `total`은 사업장·찾기 조건을 따르는 전체 줄 수, `rows`는 개찰 가까운 순 앞 줄이다. 결과 조건은 따르지 않는다.
 * - 고른 달이 이번 달이 아니면 0건이다(지난달은 개찰 전 줄이 없다).
 */
export const myAuctionLedgerBeforeOpeningSchema = z.strictObject({
  total: nonNegativeCountSchema,
  rows: z.array(auctionLedgerRowSchema).max(myAuctionLedgerBeforeOpeningMaxRows),
}).meta({ id: "MyAuctionLedgerBeforeOpening" });

/** 개표판 하루에 싣는 줄 상한이다. 성수기 하루 계정 10곳 × 공고 수십이 수백 줄이라 넉넉히 두고, 넘으면 `total`로 잘린 것을 알린다. */
export const myAuctionLedgerOpeningDayMaxRows = 1000;

/**
 * 개표판 줄 하나(공고 × 사업장)의 자리다. 결과가 난 줄은 장부와 같은 결과 말을 싣고, 아직 개찰하지 않은 줄은 결과 말 없이 `before-opening`이다 —
 * 개찰 전 줄을 결과 union에 섞지 않는 규칙(#1113)을 그대로 지킨다.
 */
export const myAuctionLedgerOpeningDayRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  state: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("opened"), result: myAuctionLedgerResultSchema }),
    z.strictObject({ kind: z.literal("before-opening") }),
  ]),
}).meta({ id: "MyAuctionLedgerOpeningDayRow" });

/**
 * 결과 `내 공고` 머리 개표판의 하루다(`include=opening-day`, #1143). 고른 달이 이번 달이고 오늘 개찰하는(했거나 할) 내 줄이 있으면 오늘,
 * 아니면 고른 달에서 내 줄이 마지막으로 개찰한 날이다.
 *
 * - 사업장·찾기 조건은 따르고 결과 조건은 따르지 않는다(결과 칩과 같다). 그날 줄은 쪽과 상관없이 다 센다 — 쪽 줄로 세면 쪽 밖 줄이 빠진다.
 * - `rows`는 개찰 이른 순이다. `total`이 `rows` 수보다 크면 상한에서 잘렸다.
 * - 고른 달에 내 줄이 하나도 없으면 null이다.
 */
export const myAuctionLedgerOpeningDaySchema = z.strictObject({
  day: kstDateTextSchema,
  /** 그날이 서버 시계의 오늘인가다. 오늘이면 화면이 지금 선을 긋는다. */
  today: z.boolean(),
  total: nonNegativeCountSchema,
  rows: z.array(myAuctionLedgerOpeningDayRowSchema).max(myAuctionLedgerOpeningDayMaxRows),
}).meta({ id: "MyAuctionLedgerOpeningDay" });

/**
 * 계정의 고른 사업장들이 고른 개찰 달에 넣은 공고 장부 한 쪽이다.
 *
 * - `months`는 달 칩이다. 사업장 조건만 따르고 찾기·결과 조건은 따르지 않는다. 0건 달도 싣는다.
 * - `pass`는 고른 달이 계정 이용권 안인지다. 밖이어도 장부는 다 싣는다(줄의 eatbid 칸이 `outside-pass`) — 지난 값은 이용권과 상관없이
 *   보이므로 화면은 `include=before-pass`의 이용권 전 값을 그때 값으로 보인다(#1150).
 * - `rows`는 개찰 늦은 순 쪽이고 `nextCursor`는 다음 쪽 첫 줄 앞 줄의 키다. `ids` 다시 읽기에는 쪽이 없다(`nextCursor` null).
 * - 근거(AGENTS 7): 산출 시각, 장부 계산 판, 읽은 회차 요약 build, 학습 값 build.
 */
export const myAuctionLedgerV1ResponseSchema = z.strictObject({
  month: kstMonthTextSchema,
  months: z.array(z.strictObject({ month: kstMonthTextSchema, count: nonNegativeCountSchema })).max(myAuctionLedgerChipMonths),
  pass: z.strictObject({ state: z.enum(["inside-pass", "outside-pass"]) }),
  /** 장부가 다룬 사업장이다. 원본 업체로 이어지지 않은 사업장은 명단 줄이 없고 `linked`가 거짓이다 — 줄 없음을 미참여로 읽지 않게 한다. */
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() })).max(maxRegisteredBusinesses),
  summary: myAuctionLedgerSummarySchema,
  rows: z.array(myAuctionLedgerRowSchema).max(myAuctionLedgerPageSize),
  nextCursor: z.string().min(3).max(64).nullable(),
  /** `include=before-opening`을 보낸 첫 쪽에만 싣는다. */
  beforeOpening: myAuctionLedgerBeforeOpeningSchema.optional(),
  /** `include=opening-day`를 보낸 첫 쪽에만 싣는다. 고른 달에 내 줄이 없으면 null이다. */
  openingDay: myAuctionLedgerOpeningDaySchema.nullable().optional(),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    /** 회차 요약 활성 build다. 없으면 null이고 줄도 없다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** build 뒤에 바로 읽은 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 그런 수집이 없으면 null이다. */
    collected: collectedAfterBuildSchema.nullable().optional(),
    /** 학습 맞춤 값 활성 build다. 쪽 줄에 값을 물은 적이 없거나 아직 계산한 적이 없으면 null이다. */
    learnedValueBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. `include=replay`로 부를 때만 싣고, 성적 build가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable().optional(),
  }),
}).meta({ id: "MyAuctionLedgerV1Response" });

export type MyAuctionLedgerResult = z.infer<typeof myAuctionLedgerResultSchema>;
export type MyAuctionLedgerRowWire = z.output<typeof myAuctionLedgerRowSchema>;
export type MyAuctionLedgerBeforeOpeningWire = z.output<typeof myAuctionLedgerBeforeOpeningSchema>;
export type MyAuctionLedgerOpeningDayWire = z.output<typeof myAuctionLedgerOpeningDaySchema>;
export type MyAuctionLedgerOpeningDayRowWire = z.output<typeof myAuctionLedgerOpeningDayRowSchema>;
export type MyAuctionLedgerV1Response = z.output<typeof myAuctionLedgerV1ResponseSchema>;
