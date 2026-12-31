/**
 * @module 책임: 확장 사이드 패널이 공고를 열지 않은 화면에 보이는 `오늘 넣을 공고` 응답(`listMyPanelTodayNotices`) — 오늘 마감할 공고, 넣은 내 사업장,
 * 전체 건수, 근거 — 를 소유한다(#1556).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { bidRateWireSchema } from "../../../values/rate";
import { maxRegisteredBusinesses } from "./business.resource";

/** 패널이 싣는 공고 수의 상한이다. 넘으면 마감이 빠른 것부터 이만큼 싣고 `total`로 알린다. */
export const maxPanelTodayNotices = 100;

/**
 * 오늘 마감할 공고 하나다. 이름·품목·하한율을 관측하지 못한 공고는 그 칸만 null이다(AGENTS 3).
 *
 * `enteredBusinessIds`는 넣은 것을 확장이 확인한 내 사업장이고 등록 순서다. 비어 있으면 넣지 않은 것이 아니라 모르는 것이다. 값은 싣지 않는다 — 추천 값은
 * 공고를 열었을 때만 준다.
 */
export const panelTodayNoticeSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organizationLabel: z.string().min(1).max(512).nullable(),
  itemLabel: z.string().min(1).max(512).nullable(),
  floorRate: bidRateWireSchema.nullable(),
  closesAt: instantTextSchema,
  enteredBusinessIds: z.array(positiveBigintTextSchema).max(maxRegisteredBusinesses),
}).meta({ id: "PanelTodayNotice" });

/**
 * KST 오늘(`day`) 마감하고 아직 마감하지 않은 공고다. 마감이 빠른 순이고 `total`은 싣지 못한 것까지 센 수다. 공고 목록 화면을 처음 열었을 때와 같은 거름
 * (최근 1년 동안 넣은 지역과 품목, PDR-0042)이라 두 곳의 건수가 같다. 이용권과 상관없이 같다.
 */
export const myPanelTodayV1ResponseSchema = z.strictObject({
  day: kstDateTextSchema,
  total: nonNegativeCountSchema,
  notices: z.array(panelTodayNoticeSchema).max(maxPanelTodayNotices),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 공고를 읽은 열린 공고 build다. */
    snapshotBuild: martBuildLineageSchema,
    /** 최근 넣은 지역과 품목을 읽은 업체 회차 build다. */
    firmRoundBuild: martBuildLineageSchema,
  }),
}).meta({ id: "MyPanelTodayV1Response" });

export type MyPanelTodayV1Response = z.output<typeof myPanelTodayV1ResponseSchema>;
