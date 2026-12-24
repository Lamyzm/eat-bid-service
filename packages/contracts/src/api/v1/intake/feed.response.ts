/**
 * @module 책임: 전국 소식 목록(`listIntakeFeed`) 공개 V1 응답 — 새 공고와 결과를 들어온 시각으로 섞은 묶음과 줄 — schema를 소유한다(#1182).
 * 섞인 차례와 묶음은 서버가 정한다 — 갈래마다 따로 받아 화면에서 섞으면 한쪽의 뒷부분이 빠진 채 시간순으로 보인다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { instantTextSchema } from "../../../atoms/instant";
import { intakeNationalMetaSchema } from "./regions.response";
import { intakeTodayNoticeRowSchema, intakeTodayResultRowSchema } from "./today.response";

/** 한 쪽이 싣는 들어온 시각 수다. 같은 시각의 새 공고 묶음과 결과 묶음은 한 쪽에 함께 담긴다. */
export const intakeFeedPageInstants = 30;
/**
 * 쪽을 읽을 때 묶음마다 싣는 줄 수다. 나머지는 `더 보기`가 그 묶음만 읽는다. 화면은 여섯 줄까지 보이고 하나만 남으면 단추 대신 그 줄을 마저 보이므로 일곱이다.
 */
export const intakeFeedPreviewRows = 7;
/** 묶음 하나의 나머지를 읽을 때 한 번에 싣는 줄 수다. */
export const intakeFeedGroupRows = 200;

const itemLabelSchema = intakeTodayNoticeRowSchema.shape.itemLabel.unwrap();

/** 오늘 수집의 새 공고 줄에서 회차에 붙이는 칸과 이 목록이 쓰지 않는 칸을 뺀다. 들어온 시각은 묶음이 갖는다. 품목 라벨은 늘 싣는다. */
export const intakeFeedNoticeRowSchema = intakeTodayNoticeRowSchema
  .omit({ runId: true, runRowCount: true, arrivedAt: true, displayBidNo: true, floorRate: true })
  .safeExtend({ itemLabel: itemLabelSchema })
  .meta({ id: "IntakeFeedNoticeRow" });
export type IntakeFeedNoticeRow = z.infer<typeof intakeFeedNoticeRowSchema>;

/** 결과 줄이다. 새 공고 줄과 같은 칸을 뺀다. */
export const intakeFeedResultRowSchema = intakeTodayResultRowSchema
  .omit({ runId: true, runRowCount: true, arrivedAt: true, displayBidNo: true, floorRate: true })
  .safeExtend({ itemLabel: itemLabelSchema })
  .meta({ id: "IntakeFeedResultRow" });
export type IntakeFeedResultRow = z.infer<typeof intakeFeedResultRowSchema>;

/**
 * 함께 들어온 한 갈래의 줄이다. `arrivedAt`은 새 공고면 줄을 처음 실은 build의 활성화 시각, 결과면 그 명단을 처음 실은 수집의 발행이 끝난 시각이라
 * (ADR 0139) 함께 들어온 줄은 값이 같다. 활성화 시각에는 그 build의 계산을 시작한 때를 적으므로, 새 공고 묶음은 먼저 보인 묶음보다 이른 시각으로
 * 나중에 나타날 수 있다. `count`는 지역 거름을 통과한 이
 * 묶음의 줄 수이고 `rows`는 그 앞부분이다. 줄 차례는 공고 id 큰 순이다.
 */
const feedGroupBase = { arrivedAt: instantTextSchema, count: nonNegativeCountSchema };
export const intakeFeedGroupSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("notices"), ...feedGroupBase, rows: z.array(intakeFeedNoticeRowSchema).max(intakeFeedGroupRows) }),
  z.strictObject({ kind: z.literal("results"), ...feedGroupBase, rows: z.array(intakeFeedResultRowSchema).max(intakeFeedGroupRows) }),
]).meta({ id: "IntakeFeedGroup" });
export type IntakeFeedGroup = z.infer<typeof intakeFeedGroupSchema>;

/**
 * - `listedDay`는 이 목록의 소식이 들어온 날(KST)이다. 오늘(`meta.day`) 전국에 들어온 소식이 하나라도 있으면 오늘이고, 하나도 없으면 7일 안에서 가장
 *   최근에 들어온 날이다. 거름과 상관없이 정하며 7일 안에도 없으면 오늘이다. 이어 읽는 요청(`before`·`group`)은 그 시각의 날을 읽는다.
 *   지난 날의 새 공고는 아직 eaT 목록에 있는 공고만이다. 그 사이 마감해 목록에서 빠진 공고는 싣지 않는다.
 * - `groups`는 늦게 들어온 묶음부터다. 같은 시각이면 새 공고, 결과 차례다.
 * - `total`은 쪽과 상관없이 거름(`kind`·`sido`·`sigungu`)을 통과한 `listedDay`의 줄 수이며 모든 묶음 `count`의 합이다. `listedDay`가 오늘이면
 *   계보(`meta.lineage`)가 같은 `getIntakeRegionCounts` 응답의 같은 지역 수와 같다.
 * - `before`는 다음 쪽을 읽을 시각(이 쪽에서 가장 이른 묶음의 시각)이고 더 없으면 null이다.
 */
export const intakeFeedV1ResponseSchema = z.strictObject({
  listedDay: kstDateTextSchema,
  groups: z.array(intakeFeedGroupSchema).max(intakeFeedPageInstants * 2),
  total: nonNegativeCountSchema,
  before: instantTextSchema.nullable(),
  meta: intakeNationalMetaSchema,
}).meta({ id: "IntakeFeedV1Response" });
export type IntakeFeedV1Response = z.infer<typeof intakeFeedV1ResponseSchema>;
