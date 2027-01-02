/**
 * @module 책임: 확장 사이드 패널이 지금 보는 공고 하나의 기록 — 이 학교 지난 낙찰, 마감 뒤 eatbid 값, 개찰 뒤 내 결과와 낙찰 업체 — 응답
 * (`getMyPanelNotice`)을 소유한다(#1389).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { kstMonthTextSchema } from "../../../atoms/calendar";
import { moneyWireSchema } from "../../../values/money";
import { bidRateWireSchema } from "../../../values/rate";
import { MY_AUCTION_LEDGER_RESULTS } from "./auction-ledger-mine.response";
import { auctionLedgerValueSchema } from "./auction-ledger.response";
import { maxRegisteredBusinesses } from "./business.resource";
import { myResultMonthSchema, myResultSpanSchema } from "./result-periods.response";

/** 패널이 싣는 지난 낙찰 수의 상한이다. 가장 최근 하나를 먼저 보이고 나머지는 펼치면 보인다. */
export const maxPanelPastAwards = 5;
/** 최근 1년의 달 수다. 결과 화면의 최근 12달과 같이 이번 달을 넣어 센다. */
export const panelRecentYearMonths = 12;

/** 같은 기관에서 낙찰로 끝난 공고 하나다. 이름은 그 업체의 가장 최근 명단 라벨이고 관측하지 못했으면 null이다(AGENTS 2). */
export const panelPastAwardSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  winnerName: z.string().min(1).max(512).nullable(),
  value: auctionLedgerValueSchema,
  /**
   * 낙찰 업체가 이 계정의 등록 사업장이면 그 사업장이고, 아니거나 낙찰 업체를 모르면 null이다. `include=my-businesses`에만 싣는다. 화면이 이름으로 맞추면
   * 이름이 같은 다른 업체를 내 낙찰로 칠한다(AGENTS 2).
   */
  wonBusinessId: positiveBigintTextSchema.nullable().optional(),
}).meta({ id: "PanelPastAward" });

/**
 * 이 공고와 하한율이 같은 지난 낙찰이다. 하한율이 다르면 낙찰값의 자리가 달라 나란히 둘 수 없다. 최근 것부터 싣고, 이 공고는 뺀다. 기관이나 하한율을
 * 모르는 공고는 고를 기준이 없어 null이고, 빈 목록은 창 안에 그런 낙찰이 없다는 뜻이다(AGENTS 3).
 */
export const panelPastAwardsSchema = z.strictObject({
  openedFrom: instantTextSchema,
  openedBefore: instantTextSchema,
  rows: z.array(panelPastAwardSchema).max(maxPanelPastAwards),
}).meta({ id: "PanelPastAwards" });

export const panelNoticeAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organizationLabel: z.string().min(1).max(512).nullable(),
  title: z.string().min(1).max(500),
  baseAmount: moneyWireSchema,
  floorRate: bidRateWireSchema.nullable(),
  closesAt: instantTextSchema.nullable(),
  openedAt: instantTextSchema.nullable(),
}).meta({ id: "PanelNoticeAuction" });

const panelValueModelSchema = z.enum(["k2", "v6", "b0", "national"]);
const panelNoValueReasonSchema = z.enum(["floor-rate-excluded", "not-computed", "not-offered"]);

/**
 * 마감 뒤에 고른 eatbid 값이 어디서 왔는가다. `served-before-close`는 마감 전에 이 계정에 보인 마지막 값, `at-close`는 보인 적이 없어 마감 시각에 알 수
 * 있던 재료로 고른 값이다. 둘을 합치면 준 적 없는 값을 준 값이라고 말하게 된다.
 */
const panelGivenBasisSchema = z.enum(["served-before-close", "at-close"]);

/** 마감 뒤 개찰 결과를 기다리는 공고의 eatbid 값이다. */
export const panelNoticeEatbidSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("value"), modelId: panelValueModelSchema, value: auctionLedgerValueSchema, basis: panelGivenBasisSchema }),
  z.strictObject({ state: z.literal("none"), reason: panelNoValueReasonSchema }),
]).meta({ id: "PanelNoticeEatbid" });

/**
 * 개찰 뒤 eatbid 값과, 그 값을 넣었다면 어땠을지다. `replay`는 결과 화면과 같은 다시 계산한 값이고(PDR-0034), 아직 계산하지 않은 공고는
 * `served-before-close`나 `at-close` 값을 실제 명단에 대본다. `verdict`는 하한이나 다른 업체의 값을 몰라 가릴 수 없으면 null이다.
 */
export const panelNoticeReplayedEatbidSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    modelId: panelValueModelSchema,
    value: auctionLedgerValueSchema,
    basis: z.enum(["replay", ...panelGivenBasisSchema.options]),
    verdict: z.enum(["won", "lost", "below-floor"]).nullable(),
  }),
  z.strictObject({ state: z.literal("none"), reason: panelNoValueReasonSchema }),
]).meta({ id: "PanelNoticeReplayedEatbid" });

/**
 * 이 사업장이 넣은 공고의 결과다. 안 넣은 공고에는 이 칸이 없다(null). 넣은 것은 알지만 명단에 줄이 없거나 단가로 적힌 공고라 기초금액 대비 %로 옮길 수
 * 없으면 `value`만 null이다. `result`는 사이트의 결과 화면과 같은 말이다. `place`는 하한 이상 가운데 낮은 투찰률부터 센 등수이고, 하한미달이거나 명단을
 * 견줄 수 없으면 null이다. 사이트의 공고 상세와 같은 셈이다. eaT 순위는 하한미달 업체에도 붙어 있어 쓰지 않는다.
 */
export const panelNoticeOwnBidSchema = z.strictObject({
  result: z.enum(MY_AUCTION_LEDGER_RESULTS).exclude(["roster-pending"]),
  value: auctionLedgerValueSchema.nullable(),
  place: nonNegativeCountSchema.nullable(),
  belowFloor: z.boolean().nullable(),
}).meta({ id: "PanelNoticeOwnBid" });

/** 이름이나 값을 모르면 그 칸만 null이다. 단가로 적힌 공고는 낙찰 업체를 알아도 값을 기초금액 대비 %로 옮길 수 없다. */
export const panelNoticeFirmSchema = z.strictObject({
  name: z.string().min(1).max(512).nullable(),
  value: auctionLedgerValueSchema.nullable(),
}).meta({ id: "PanelNoticeFirm" });

/**
 * 견준 공고(eatbid 값이 있는 공고, `replay.compared`)에서만 센 내 낙찰이다. 사이트 홈과 공고 상세의 `내 낙찰`이 이 수다. `figures.won`은 넣은 공고
 * 전체의 낙찰이라 `replay.won` 옆에 세우면 두 수의 기준이 달라진다(#1707). 달은 `months`와 같은 순서다.
 */
const panelComparedWonSchema = z.strictObject({
  total: nonNegativeCountSchema,
  months: z.array(z.strictObject({ month: kstMonthTextSchema, won: nonNegativeCountSchema })).max(panelRecentYearMonths),
});

/** 값을 낸 규칙의 판과 자료 build다(AGENTS 7). */
const panelNoticeMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(64),
  roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  replayBuildId: positiveBigintTextSchema.nullable(),
}).meta({ id: "PanelNoticeMeta" });

/**
 * 이 사업장의 최근 1년이다(`include=recent-year`, #1556). 이번 달까지 열두 달이고 이번 달은 지금까지 개찰한 공고만 센다. 숫자의 꼴과 셈이 결과 화면의 기간
 * 집계(`getMyResultPeriods`)와 같다. 내 낙찰은 `won`, eatbid 값이었다면 낙찰했을 공고는 `replay.won`이고 견준 공고는 `replay.compared`다.
 * 원본 업체로 이어지지 않은 사업장은 `linked`가 거짓이고, 그때 0건은 낙찰하지 못했다는 뜻이 아니다(AGENTS 3).
 */
export const panelRecentYearSchema = z.strictObject({
  linked: z.boolean(),
  total: myResultSpanSchema,
  months: z.array(myResultMonthSchema).max(panelRecentYearMonths),
  /** `include=recent-year-compared-won`으로 물은 요청에만 있다. */
  comparedWon: panelComparedWonSchema.optional(),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    replayBuildId: positiveBigintTextSchema.nullable(),
  }),
}).meta({ id: "PanelRecentYear" });

/** 공고를 찾은 상태가 함께 싣는 사실이다. `pass`부터는 `include`로 물은 요청에만 있다(#1556). */
const foundNoticeSchema = z.strictObject({
  auction: panelNoticeAuctionSchema,
  pastAwards: panelPastAwardsSchema.nullable(),
  meta: panelNoticeMetaSchema,
  /** 이용권이 있는가다(`include=without-pass`). `none`이면 이 공고에 준 eatbid 값은 싣지 않는다. */
  pass: z.enum(["active", "none"]).optional(),
  /**
   * 이 계정의 사업장 가운데 이 공고에 넣은 것을 확장이 확인한 곳이다(`include=my-businesses`). 등록 순서다. 여기 없는 사업장은 넣지 않은 것이 아니라
   * 모르는 것이다(AGENTS 3). 얼마를 넣었는지는 싣지 않는다.
   */
  enteredBusinessIds: z.array(positiveBigintTextSchema).max(maxRegisteredBusinesses).optional(),
  recentYear: panelRecentYearSchema.optional(),
  /** 원천이 적은 품목 글자다(`include=item-label`). 관측하지 못했으면 null이다. */
  itemLabel: z.string().min(1).max(512).nullable().optional(),
});

/**
 * 공고가 어디까지 왔는지로 가른다.
 * - `no-pass`: 이용권이 없다. 다른 사실은 싣지 않는다 — 숨김을 확장 화면에 맡기지 않는다. `include=without-pass`로 물으면 이 상태 대신 공고의 상태를 낸다.
 * - `auction-not-found`: 열린 공고에도, 이 사업장이 넣었거나 확장이 본 마감 공고에도 없다.
 * - `cancelled`: eaT가 공고를 취소했다(원천 상태 `공고취소`). 개찰 결과가 오지 않는다.
 * - `open`: 마감 전이다. 마감 시각을 모르면 개찰 시각 전까지다. 값은 `getMyBusinessBidValue`가 준다.
 * - `waiting`: 마감했지만 결과를 아직 싣지 않는다. 개찰 + 20분 전에는 받아 둔 명단이 있어도 이 상태다.
 * - `opened`: 명단을 관측했다. `winner`는 낙찰 업체, `runnerUp`은 낙찰 업체를 뺀 하한 이상 가운데 가장 낮은 업체다.
 */
export const myPanelNoticeV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("auction-not-found") }),
  foundNoticeSchema.safeExtend({ state: z.literal("cancelled") }),
  foundNoticeSchema.safeExtend({ state: z.literal("open") }),
  foundNoticeSchema.safeExtend({
    state: z.literal("waiting"),
    /** 명단을 공개하는 경계(개찰 + 20분)다. 개찰 시각을 모르면 null이다. */
    rosterExpectedAt: instantTextSchema.nullable(),
    /** 확장이 이 사업장의 eaT 화면에서 본 마지막 넣은 금액이다. 본 적이 없거나 마감 시각을 모르는 공고면 null이다. */
    bid: auctionLedgerValueSchema.nullable(),
    eatbid: panelNoticeEatbidSchema,
  }),
  foundNoticeSchema.safeExtend({
    state: z.literal("opened"),
    outcome: z.enum(["awarded", "failed", "undetermined"]),
    floor: auctionLedgerValueSchema.nullable(),
    bidderCount: nonNegativeCountSchema,
    belowFloorCount: nonNegativeCountSchema.nullable(),
    own: panelNoticeOwnBidSchema.nullable(),
    winner: panelNoticeFirmSchema.nullable(),
    runnerUp: panelNoticeFirmSchema.nullable(),
    eatbid: panelNoticeReplayedEatbidSchema,
  }),
]).meta({ id: "MyPanelNoticeV1Response" });

export type MyPanelNoticeV1Response = z.output<typeof myPanelNoticeV1ResponseSchema>;
export type PanelRecentYearWire = z.output<typeof panelRecentYearSchema>;
export type PanelPastAwardsWire = z.output<typeof panelPastAwardsSchema>;
export type PanelNoticeReplayedEatbidWire = z.output<typeof panelNoticeReplayedEatbidSchema>;
