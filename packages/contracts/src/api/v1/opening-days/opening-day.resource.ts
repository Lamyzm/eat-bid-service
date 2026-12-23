/**
 * @module 책임: 하루 개찰 그림에 서는 공고 한 줄 — 상태마다 실을 수 있는 칸이 다른 공고 사실과 넣은 금액의 낮은 순 차이 글 — schema를 소유한다
 * (ADR 0134 결정 3).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { bidRateWireSchema } from "../../../values/rate";
import { auctionLedgerValueSchema } from "../me/auction-ledger.response";

/**
 * 넣은 금액을 낮은 순으로 늘어놓고 첫 값 뒤로는 앞 값과의 차이만 적은 원 단위 글이다(`"9012000,1500,0,320"` = 9,012,000 · 9,013,500 ·
 * 9,013,500 · 9,013,820원). 가장 많은 날은 넣은 값이 10만 개가 넘어 줄마다 객체로 풀면 본문이 다섯 배가 된다(ADR 0134 크기 표).
 *
 * - 명단에 적힌 금액(`submittedAmount`)만 싣고 eaT 계산 금액은 싣지 않는다. 금액을 관측하지 못한 줄은 빠지므로 개수가 `bidderCount`보다
 *   적을 수 있다. 한 줄도 없으면 빈 글이다. 철회한 업체의 금액은 들어 있고 철회 여부는 명단 응답에 있다.
 * - 소수는 원 아래 금액이 관측됐을 때만 붙는다. 더할 때 부동소수점을 쓰지 않는다.
 * - 업체 이름·시각·번호는 싣지 않는다. 공고를 열 때 `getAuctionRoster`에서 읽는다.
 */
export const submittedAmountDeltasSchema = z.string()
  .max(48_000)
  .regex(/^(?:[0-9]+(?:\.[0-9]{1,2})?(?:,[0-9]+(?:\.[0-9]{1,2})?)*)?$/)
  .meta({
    id: "SubmittedAmountDeltas",
    description: "Ascending KRW amounts as comma-separated text: the first amount, then each difference from the previous one.",
    example: "9012000,1500,0,320",
  });

/** 상태와 상관없이 싣는 공고 사실이다. 개찰 전 공고에도 있는 값만 둔다. */
const openingDayNoticeSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  /** 읽은 개정본이다. 다시 보기가 `getAuctionRoster?revisionId=`로 같은 명단을 연다. */
  revisionId: positiveBigintTextSchema,
  displayBidNo: z.string().min(1).max(512).nullable(),
  title: z.string().min(1).max(4096).nullable(),
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    label: z.string().min(1).max(512).nullable(),
  }),
  /** 공고가 적은 품목 라벨 관측이다. 코드가 아니다. */
  itemLabel: z.string().min(1).max(4096).nullable(),
  /** 공고지역(학교 소재지) 코드 값 id다. 이름은 응답의 `regions`에 한 번만 싣는다. 번역하지 못한 축은 null이다. */
  sidoCodeValueId: positiveBigintTextSchema.nullable(),
  sigunguCodeValueId: positiveBigintTextSchema.nullable(),
  /** 공고에 적힌 개찰 **예정** 시각이다. 실제로 개찰한 시각은 아직 수집하지 않는다. */
  scheduledOpeningAt: instantTextSchema,
  baseAmount: moneyWireSchema,
  floorRate: bidRateWireSchema.nullable(),
});

/** 명단이 공개된 공고에만 있는 칸이다. `scheduled`·`roster-pending`에는 이 칸들이 아예 없다(ADR 0134 결정 5). */
const openingDayResultSchema = openingDayNoticeSchema.safeExtend({
  /** 예정가격이다. 추첨하지 않았거나 관측하지 못했으면 null이다. */
  plannedAmount: moneyWireSchema.nullable(),
  /** 이 공고의 하한이다. 장부·공고 상세와 같은 셈이라 같은 공고에서 같은 숫자다. 예정가격이나 하한율을 모르면 null이다. */
  floor: auctionLedgerValueSchema.nullable(),
  /** 명단에 적힌 업체 줄 수다. 명단 블록을 관측하지 못한 채 유찰·낙찰만 알면 null이다. */
  bidderCount: nonNegativeCountSchema.nullable(),
  submittedAmountDeltas: submittedAmountDeltasSchema,
  /**
   * `submittedAmountDeltas` 앞에서부터 하한 미달인 금액의 개수다. 비교는 화면에 보이는 `floor`가 아니라 원 아래까지 센 하한 금액으로 한다 —
   * 화면이 반올림한 하한으로 다시 비교하면 하한에 딱 붙은 값의 색이 뒤집힌다. 하한을 모르면 null이다.
   */
  belowFloorCount: nonNegativeCountSchema.nullable(),
});

/**
 * 공고 한 줄이다. 상태가 실을 수 있는 칸을 정한다.
 * - `scheduled` 개찰 예정 시각 전.
 * - `roster-pending` 개찰 예정 시각은 지났지만 명단 공개 전(예정 + 20분)이거나 명단을 아직 받지 못함.
 * - `awarded` eaT가 낙찰을 냈다. 낙찰 업체와 금액은 원천 판정 그대로다. `하한 이상 최저`로 다시 셈하지 않는다.
 * - `failed` 유찰. 원천 공고 상태가 유찰이거나, 장부와 같은 규칙으로 유찰이다.
 * - `unknown` 명단은 공개됐지만 원천 낙찰 판정이 없어 결과를 말하지 못함.
 */
export const openingDayAuctionSchema = z.discriminatedUnion("state", [
  openingDayNoticeSchema.safeExtend({ state: z.literal("scheduled") }),
  openingDayNoticeSchema.safeExtend({ state: z.literal("roster-pending") }),
  openingDayResultSchema.safeExtend({
    state: z.literal("awarded"),
    award: z.strictObject({
      supplierPartyId: positiveBigintTextSchema,
      /** 이 명단 줄에 적힌 업체 이름이다. */
      name: z.string().min(1).max(512).nullable(),
      submittedAmount: moneyWireSchema.nullable(),
    }),
  }),
  openingDayResultSchema.safeExtend({ state: z.literal("failed") }),
  openingDayResultSchema.safeExtend({ state: z.literal("unknown") }),
]).meta({ id: "OpeningDayAuction" });
export type OpeningDayAuctionWire = z.infer<typeof openingDayAuctionSchema>;
