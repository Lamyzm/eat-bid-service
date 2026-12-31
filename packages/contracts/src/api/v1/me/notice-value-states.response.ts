/**
 * @module 책임: 공고마다 값이 있는지(`listMyNoticeValueStates`)의 공개 응답 — 공고 하나에 상태 하나와 근거 — 을 소유한다(#1546). 값은 싣지 않는다.
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { maxNoticeValueIds, NOTICE_VALUE_ABSENT_REASONS } from "./notice-values.response";

/**
 * 공고 하나의 상태다. 보이는 쪽 값(`getMyNoticeValues`)의 표 한 칸(`summary`)과 같은 판정이다. 그 칸에 값이 있으면 `value`이고, 없으면 그 까닭이다.
 * 사업장 값이 섞였을 때의 판정은 `summary`가 소유하고 여기서 다시 정하지 않는다. 까닭의 뜻은 `NOTICE_VALUE_ABSENT_REASONS`와 같다.
 */
export const NOTICE_VALUE_STATES = ["value", ...NOTICE_VALUE_ABSENT_REASONS] as const;
export const noticeValueStateSchema = z.enum(NOTICE_VALUE_STATES).meta({ id: "NoticeValueState" });

/**
 * - `rows`는 물은 공고 가운데 지금 열린 공고만 물은 순서대로 싣는다. 그 사이 마감·취소된 공고는 말없이 빠진다.
 * - 금액과 비율을 실을 자리가 없다. 보이지 않은 값이라 화면 장부(ADR 0068)에도 남지 않는다.
 * - 근거(AGENTS 7): 산출 시각, 계산 판(보이는 쪽 값과 같은 판), 공고를 읽은 활성 열린 공고 build.
 */
export const myNoticeValueStatesV1ResponseSchema = z.strictObject({
  rows: z.array(z.strictObject({ auctionId: positiveBigintTextSchema, state: noticeValueStateSchema })).max(maxNoticeValueIds),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    openAuctionSnapshotBuild: martBuildLineageSchema,
  }),
}).meta({ id: "MyNoticeValueStatesV1Response" });

export type NoticeValueState = z.output<typeof noticeValueStateSchema>;
export type MyNoticeValueStatesV1Response = z.output<typeof myNoticeValueStatesV1ResponseSchema>;
