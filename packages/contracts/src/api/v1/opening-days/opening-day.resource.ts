/**
 * @module 책임: 하루 개찰 그림의 재료 — 상태마다 실을 수 있는 칸이 다른 공고 줄, 하한과의 거리로 적은 넣은 값의 점, 시도별 상태 건수 — schema를
 * 소유한다(ADR 0134 결정 3).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";

/**
 * 하한의 한쪽에 있는 넣은 값들을 **하한과의 거리**로 적은 글이다. 단위는 기초금액 대비 0.001%p이고, 가까운 순서로 첫 값은 거리, 다음부터는 앞
 * 값과의 차이다(`"0,3,12,85"` = 하한과 0 · 0.003 · 0.015 · 0.100%p).
 *
 * - 거리는 원 금액으로 셈해 내린다. 하한에서 0.1%p 안쪽은 0.001%p, 그 밖은 0.01%p 칸이고 같은 칸의 점은 하나로 줄인다. 그래서 점의 수는 업체
 *   수가 아니다 — 세는 숫자는 `bidderCount`와 `belowFloorCount`를 쓴다.
 * - 원 금액, 넣은 순서, 업체는 이 글에 없다. 공고 몇십 건을 크게 그릴 때는 `listAuctionRosters`에서, 공고 하나를 열 때는
 *   `getAuctionRoster`에서 읽는다.
 */
export const floorGapPointsSchema = z.string()
  .max(24_000)
  .regex(/^(?:[0-9]+(?:,[1-9][0-9]*)*)?$/)
  .meta({
    id: "FloorGapPoints",
    description: "Distinct distances from the floor in 0.001 percentage points of the base amount, ascending: the first distance, "
      + "then each difference from the previous one.",
    example: "0,3,12,85",
  });

/** 상태와 상관없이 싣는 공고 사실이다. 개찰 전 공고에도 있는 값만 둔다(ADR 0134 결정 5). */
const openingDayNoticeSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organizationLabel: z.string().min(1).max(512).nullable(),
  title: z.string().min(1).max(4096).nullable(),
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

/**
 * 명단을 공개했고 유찰이 아닌 공고에만 있는 칸이다. 업체 수와 하한미달 수는 점을 줄이기 전 명단에서 철회한 업체까지 넣어 센다(PDR-0040 결정 12).
 */
const openingDayResultSchema = openingDayNoticeSchema.safeExtend({
  /** 하한(하한율 × 예정가격)의 기초금액 대비 %다. 장부·공고 상세의 하한과 같은 셈이다. 예정가격이나 하한율을 모르거나 단가로 적힌 공고는 null이다. */
  floorBaseRate: baseRelativeBidRateWireSchema.nullable(),
  /** 명단에 적힌 업체 줄 수다. 낙찰만 알고 명단을 받지 못했으면 null이다. */
  bidderCount: nonNegativeCountSchema.nullable(),
  /** 업체 줄 가운데 넣은 금액을 관측하지 못한 수다. 이 줄은 점에도 하한미달 수에도 없다. */
  unobservedAmountCount: nonNegativeCountSchema.nullable(),
  /** 넣은 금액이 하한 금액(원 아래 둘째 자리까지 내림)보다 낮은 업체 수다. `floorBaseRate`가 null이면 null이다. */
  belowFloorCount: nonNegativeCountSchema.nullable(),
});

/**
 * 공고 한 줄이다. 상태가 실을 수 있는 칸을 정한다.
 * - `scheduled` 개찰 예정 시각 전.
 * - `roster-pending` 개찰 예정 시각은 지났지만 명단 공개 전(예정 + 20분)이거나 명단을 아직 받지 못함.
 * - `failed` 유찰. eaT의 공고 상태로만 정한다. eaT가 명단과 예정가격을 주지 않아 공고 사실만 있다.
 * - `awarded` eaT가 낙찰을 냈다. `하한 이상 최저`로 다시 셈하지 않는다.
 * - `unknown` 명단은 공개됐지만 eaT의 낙찰 표시가 없어 결과를 말하지 못함.
 */
export const openingDayAuctionSchema = z.discriminatedUnion("state", [
  openingDayNoticeSchema.safeExtend({ state: z.literal("scheduled") }),
  openingDayNoticeSchema.safeExtend({ state: z.literal("roster-pending") }),
  openingDayNoticeSchema.safeExtend({ state: z.literal("failed") }),
  openingDayResultSchema.safeExtend({
    state: z.literal("awarded"),
    award: z.strictObject({
      /**
       * 명단 줄에 적힌 낙찰 업체 이름이다. 관측하지 못했으면 null이다. 정정 요청으로 이름을 내리는 기능은 아직 서버에 없다(PDR-0040 결정 13). 생길 때
       * 화면이 `비공개 업체`를 쓸 수 있게 두 경우를 구분하는 칸을 더한다.
       */
      name: z.string().min(1).max(512).nullable(),
      /** 낙찰값의 기초금액 대비 %다. 장부의 `winning`과 같은 셈이고, 옮길 수 없는 공고는 null이다. */
      baseRate: baseRelativeBidRateWireSchema.nullable(),
    }),
  }),
  openingDayResultSchema.safeExtend({ state: z.literal("unknown") }),
]).meta({ id: "OpeningDayAuction" });
export type OpeningDayAuctionWire = z.infer<typeof openingDayAuctionSchema>;

/** 상태마다의 공고 수다. 다섯을 더하면 그 지역의 공고 전체다. */
export const openingDayStateCountsSchema = z.strictObject({
  scheduled: nonNegativeCountSchema,
  rosterPending: nonNegativeCountSchema,
  failed: nonNegativeCountSchema,
  awarded: nonNegativeCountSchema,
  unknown: nonNegativeCountSchema,
}).meta({ id: "OpeningDayStateCounts" });

/** 공고지역 시도 하나의 상태별 건수다. 시도를 번역하지 못한 공고는 `sidoCodeValueId`가 null인 한 줄이고 전국 합계에만 든다. */
export const openingDaySidoCountsSchema = z.strictObject({
  sidoCodeValueId: positiveBigintTextSchema.nullable(),
  counts: openingDayStateCountsSchema,
}).meta({ id: "OpeningDaySidoCounts" });

/** 지역 코드 이름 사전과 시도 목록의 상한이다. 시군구까지 약 250개다. */
export const maxOpeningDayRegions = 1_024;
export const maxOpeningDaySidos = 64;
