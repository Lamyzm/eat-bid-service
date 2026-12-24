/**
 * @module 책임: 오늘 수집(`listTodayIntake`) 공개 V1 응답 — 오늘 회차 띠, 시도별 건수, 회차에 붙은 새 공고·개찰 결과 줄과 계보 meta — schema를 소유한다(05 §5.5).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { CODE_SCHEME_NAMES } from "../../../atoms/code-scheme-names";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { moneyWireSchema } from "../../../values/money";
import { auctionItemAtomSchema, AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";
import { sidoShapeKeySchema } from "../analysis/areas/area-national.response";

/** 한 쪽의 줄 수다. 화면은 20줄 + `더 보기`로 잇는다(L3 결정). */
export const intakeTodayPageSize = 20;
/** 기본 읽기에서 회차마다 싣는 줄 수다. 그 회차의 나머지는 `이 회차 N건`을 눌러 `runId`로 받는다(05 §5.5). */
export const intakeTodayRunPreviewRows = 3;
/** 최근 목록(`include=recent`)이 싣는 줄 수다. 홈 `방금 나온 결과`가 최근 60건을 보인다(#1243). */
export const intakeTodayRecentRows = 60;
/** 오늘 낙찰 업체 순위(`include=winners`)가 싣는 업체 수다. 홈 빈 상황의 `오늘 전국 낙찰 1위`가 여섯 곳을 보인다. */
export const maxIntakeTodayWinners = 10;
/** 하루 회차 상한이다. 매일 24시간 도는 poll-open 144회 + poll-results 288회 + 정리 회차(결과 갈래 하루 433회차, ADR 0133)를 넉넉히 덮는다. */
export const maxIntakeTodayRuns = 600;

/**
 * 수집 회차(`ingest.run`) 한 줄의 id다. 한 workflow가 run을 여럿 남기면(#391) 그 회차에서 가장 늦게 끝난 run의 id를 대표로 쓴다.
 * 대소문자를 섞으면 같은 회차가 두 문자열이 되므로 소문자 canonical 꼴만 받는다.
 */
export const intakeRunIdSchema = z.string()
  .length(36)
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  .meta({ id: "IntakeRunId", description: "Canonical lowercase UUID text of the representative ingest run of one collection round." });

export const intakeTodayKindSchema = z.enum(["notices", "results"]).meta({ id: "IntakeTodayKind" });
export type IntakeTodayKind = z.infer<typeof intakeTodayKindSchema>;

/**
 * 회차 하나다. 회차는 `ingest.run` 실제 기록만이고(L3 결정) workflow 하나 = 회차 하나로 묶는다. `count`는 이 회차에 붙은 오늘 줄 수이며
 * 0이 정상일 수 있다 — 회차가 끝나도 화면 줄은 build가 활성화돼야 생기고, 개찰 결과는 회차 요약 build가 하루 몇 번만 서기 때문이다.
 * `reconcile`은 아침 정리 회차(`daily-reconcile`)라 화면 띠가 따로 그린다. 참가제한지역 거름을 보냈다면 `count`도 거름을 통과한 줄만 센다.
 */
export const intakeTodayRunSchema = z.strictObject({
  runId: intakeRunIdSchema,
  kind: z.enum(["poll", "reconcile"]),
  startedAt: instantTextSchema,
  endedAt: instantTextSchema,
  count: nonNegativeCountSchema,
}).meta({ id: "IntakeTodayRun" });
export type IntakeTodayRun = z.infer<typeof intakeTodayRunSchema>;

/**
 * 시도 하나의 오늘 건수다. 시도는 eaT **공고지역**(학교 소재지) 체계이고 참가제한지역과 섞지 않는다(AGENTS 6). `shapeKeys`는 그 시도 코드를
 * 도형 체계로 잇는 `core.code_mapping`의 검토된 매핑이며 없으면 비어 지도에서 빠지고 목록에는 남는다.
 */
export const intakeTodaySidoSchema = z.strictObject({
  sido: codeReferenceSchema,
  shapeKeys: z.array(sidoShapeKeySchema).max(4),
  count: nonNegativeCountSchema,
}).meta({ id: "IntakeTodaySido" });
export type IntakeTodaySido = z.infer<typeof intakeTodaySidoSchema>;

/**
 * 시도(`sido` query) 거름과 무관한 오늘 전체 건수다. 참가제한지역 거름(`eligibilityArea`)을 보냈다면 그 거름을 통과한 줄을 센다 — 거른 뒤에도
 * 시도는 공고지역 시도 그대로다(AGENTS 6). 공고지역을 번역하지 못한 줄은 `unknownRegionCount`로 남긴다 — 지도에서 사라지게 두지 않는다(AGENTS 3).
 */
export const intakeTodayBySidoSchema = z.strictObject({
  sidos: z.array(intakeTodaySidoSchema).max(64),
  unknownRegionCount: nonNegativeCountSchema,
}).meta({ id: "IntakeTodayBySido" });

/** 기관은 정체성 `organizationId`와 관측 라벨이다. 라벨은 표시값이지 조인 키가 아니다(AGENTS 2). */
export const intakeTodayOrganizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  label: z.string().min(1).max(512).nullable(),
}).meta({ id: "IntakeTodayOrganization" });

/** 공고지역 두 축이다. 같은 build 체계 안의 계층이며 번역되지 않은 축은 null이다. */
export const intakeTodayRegionSchema = z.strictObject({
  sido: codeReferenceSchema.nullable(),
  sigungu: codeReferenceSchema.nullable(),
}).meta({ id: "IntakeTodayRegion" });

/**
 * 줄 공통 칸이다. `arrivedAt`은 화면이 이 줄을 처음 읽을 수 있게 된 시각이다 — 새 공고는 줄을 처음 실은 build의 활성화 시각, 결과는 명단을 처음 실은
 * 발행이 끝난 시각이다(ADR 0139). 화면의 `HH:MM 받음`이며 수집이 처음 본 시각이 아니다(API 역할은 `ingest.attempt_first_seen`을 읽지 못한다).
 * `runId`는 이 시각까지 끝난 이 갈래의 마지막 회차이고, 그런 회차 기록이 없으면 null이다.
 */
const intakeTodayRowBaseSchema = z.strictObject({
  auctionAttemptId: positiveBigintTextSchema,
  runId: intakeRunIdSchema.nullable(),
  // 같은 회차·같은 시도 거름 안의 줄 수다. 화면의 `이 회차 N건`이며 회차 띠의 `count`(거름 없음)와 다를 수 있다.
  runRowCount: nonNegativeCountSchema,
  arrivedAt: instantTextSchema,
  organization: intakeTodayOrganizationSchema.nullable(),
  // 상세에서 오는 관측 문자열이다. 아직 상세를 따지 않은 공고는 null이다. 공고번호는 표시·복사용이지 정체성이 아니다(AGENTS 2).
  title: z.string().min(1).max(512).nullable(),
  displayBidNo: z.string().min(1).max(64).nullable(),
  region: intakeTodayRegionSchema,
  baseAmount: moneyWireSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
  // eaT가 공고에 붙인 품목 분류 라벨(관측 문자열, 화면 `학교 · 품목`)이다. `include=item`을 보낸 요청에만 싣고, 관측이 없으면 null이다.
  itemLabel: z.string().min(1).max(512).nullable().optional(),
});

/** 새 공고 줄이다. 활성 열린 공고 snapshot에서 오늘 처음 보인 공고다. */
export const intakeTodayNoticeRowSchema = intakeTodayRowBaseSchema.safeExtend({
  closesAt: instantTextSchema.nullable(),
  opensAt: instantTextSchema.nullable(),
}).meta({ id: "IntakeTodayNoticeRow" });
export type IntakeTodayNoticeRow = z.infer<typeof intakeTodayNoticeRowSchema>;

/**
 * 개찰 결과 줄이다. 활성 회차 요약에서 명단이 오늘 처음 보인 회차다. 화면 줄은 `10:00 개찰 · 10:05 받음`이라 개찰 시각을 함께 싣는다.
 * `winner`가 null이면 낙찰 판정이 관측되지 않은 것이고 유찰이라고 단정하지 않는다(AGENTS 3). 낙찰 업체는 공개 명단의 실명이다.
 */
export const intakeTodayResultRowSchema = intakeTodayRowBaseSchema.safeExtend({
  openedAt: instantTextSchema.nullable(),
  winner: z.strictObject({
    supplierPartyId: positiveBigintTextSchema,
    label: z.string().min(1).max(512).nullable(),
  }).nullable(),
  // 낙찰 사정률을 기초금액 분모로 옮긴 값이다. 사정률 축은 분모가 예정가격이라 싣지 않는다(AGENTS 15).
  awardedBidRate: baseRelativeBidRateWireSchema.nullable(),
  // 명단 수(참여 업체 수) 관측이다. 미관측이면 null이다.
  listCount: nonNegativeCountSchema.nullable(),
}).meta({ id: "IntakeTodayResultRow" });
export type IntakeTodayResultRow = z.infer<typeof intakeTodayResultRowSchema>;

/**
 * 참가제한지역 거름을 보낸 요청(`eligibilityArea`)에만 싣는 거름 기준이다. 거름은 eaT 참가제한지역 체계 하나로 하고(AGENTS 6) 줄의 시도·`bySido`는
 * 거른 뒤에도 공고지역 시도다 — 이 값이 두 체계를 한 응답에서 어떻게 쓰는지 말한다.
 *
 * - `scheme`: 거름이 쓴 코드 체계다. 공고지역이 아니라 참가제한지역이다.
 * - `areaCount`: 요청한 id 중 이 체계에 속해 거름에 실제로 쓴 수다. 요청한 수보다 적으면 다른 체계의 id가 섞여 온 것이고, 0이면 아무 줄도
 *   통과하지 못한다.
 * - `unobservedCount`: 그 날 줄 중 제한지역을 관측하지 못해 거름 밖에 둔 수다. 제한 없음으로 단정하지도, 내 지역이라고 하지도 않는다(AGENTS 3).
 *   열린 공고 목록(ADR 0048 결정 3)과 달리 목록에 남기지 않는 까닭은 이 화면이 `내 지역의 공고 N건`을 세기 때문이고, 못 본 줄은 이 수로만 말한다.
 */
export const intakeTodayEligibilityFilterSchema = z.strictObject({
  scheme: z.literal(CODE_SCHEME_NAMES.eligibilityArea),
  areaCount: nonNegativeCountSchema,
  unobservedCount: nonNegativeCountSchema,
}).meta({ id: "IntakeTodayEligibilityFilter" });
export type IntakeTodayEligibilityFilter = z.infer<typeof intakeTodayEligibilityFilterSchema>;

/**
 * 계보다. `lineage`는 줄을 읽은 활성 build(새 공고는 열린 공고 snapshot, 결과는 회차 요약)이고 활성 build가 없으면 계보 전체가 null이며
 * 줄도 없다 — run이 끝나도 build 전에는 줄이 없다(05 §5.5). `sampleCount`는 시도 거름 없는 그 날 갈래 전체 줄 수이고, 참가제한지역 거름을
 * 보냈다면 그 거름을 통과한 줄 수다(`runs[].count`·`bySido`도 같은 줄로 센다). `day`는 서버 시계의 KST 오늘, `calculationVersion`은 회차에
 * 붙이는 규칙의 판이다(AGENTS 7). `eligibility`는 거름을 보낸 요청에만 있다 — 옛 web이 모르는 key를 받지 않는다(time-and-value-contracts §7).
 */
export const intakeTodayMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  day: kstDateTextSchema,
  lineage: martBuildLineageSchema,
  calculationVersion: z.string().min(1).max(32),
  sampleCount: nonNegativeCountSchema,
  eligibility: intakeTodayEligibilityFilterSchema.optional(),
}).meta({ id: "IntakeTodayMeta" });

/**
 * 오늘 나온 결과 전체의 낙찰 업체 순위다(`include=winners`). 결과 줄의 `winner`와 같은 열(eaT 낙찰 결정의 업체)로 세므로, 오늘 결과 줄에서
 * 업체마다 센 수와 같다. 하한 위 최저로 낙찰 업체를 추정하지 않는다 — 공개 칸은 관측된 결정만 쓴다(AGENTS 3).
 *
 * - `results`: 센 결과 줄 수(시도 거름 없음, 참가제한지역 거름을 보냈다면 통과한 줄)다. `meta.sampleCount`와 같다.
 * - `awarded`: 그 가운데 낙찰 업체가 관측된 결과다.
 * - `top`: 같은 수면 같은 순위(1, 2, 2, 4)이고, 같은 수 안에서는 이름순, 그다음 업체 id순이다. 업체는 숫자 id로 센다(AGENTS 2).
 */
export const intakeTodayWinnersSchema = z.strictObject({
  results: nonNegativeCountSchema,
  awarded: nonNegativeCountSchema,
  top: z.array(z.strictObject({
    rank: z.number().int().min(1),
    supplierPartyId: positiveBigintTextSchema,
    name: z.string().min(1).max(512).nullable(),
    auctionCount: nonNegativeCountSchema,
  })).max(maxIntakeTodayWinners),
}).meta({ id: "IntakeTodayWinners" });

/**
 * 오늘 새 공고의 품목 원자별 수다(`include=item-counts`). 품목·이름·시도 거름과 상관없이 늘 오늘 전체로 센다(참가제한지역 거름을 보냈다면
 * 통과한 줄). 한 공고가 원자 여럿에 걸리면 그 원자마다 세므로 합이 공고 수보다 클 수 있다. `items`는 원자 여덟 개를 늘 같은 순서로 싣고(0건
 * 포함), 원자를 하나도 관측하지 못한 공고는 `unknownItemCount`다(화면 `품목 미표시`).
 */
export const intakeTodayItemCountsSchema = z.strictObject({
  items: z.array(z.strictObject({ item: auctionItemAtomSchema, count: nonNegativeCountSchema })).length(AUCTION_ITEM_ATOMS.length),
  unknownItemCount: nonNegativeCountSchema,
}).meta({ id: "IntakeTodayItemCounts" });

/**
 * 최근 목록이다(`include=recent`). 회차 묶음 없이 받은 시각 늦은 순, 같은 시각이면 공고 id 큰 순 앞 `intakeTodayRecentRows`줄이다. `total`은
 * 쪽 크기와 상관없이 거름(`sido`·`items`·`itemUnknown`·`q`)을 모두 통과한 오늘 줄 수다(화면 `축산 공고 N건`).
 */
const intakeTodayRecentBase = { total: nonNegativeCountSchema };

const intakeTodayBaseResponseSchema = z.strictObject({
  // 회차 띠다. 이른 회차부터다(띠가 시간 축이다).
  runs: z.array(intakeTodayRunSchema).max(maxIntakeTodayRuns),
  bySido: intakeTodayBySidoSchema,
  // 다음 쪽을 읽을 쪽 키(이 쪽 마지막 줄의 공고 id)다. 더 없으면 null이다.
  nextCursor: positiveBigintTextSchema.nullable(),
  meta: intakeTodayMetaSchema,
});

/**
 * 줄은 회차 묶음 순(최근 회차 먼저)이고 회차 안에서는 받은 시각 늦은 순, 같은 시각이면 공고 id 큰 순이다. 기본 읽기는 회차마다 앞
 * `intakeTodayRunPreviewRows`줄만, `runId`를 주면 그 회차의 줄 전부를 쪽으로 나눠 낸다.
 */
export const intakeTodayV1ResponseSchema = z.discriminatedUnion("kind", [
  intakeTodayBaseResponseSchema.safeExtend({
    kind: z.literal("notices"),
    rows: z.array(intakeTodayNoticeRowSchema).max(intakeTodayPageSize),
    /**
     * `lastNoticeDay`는 오늘 앞에서 새 공고가 마지막으로 들어온 KST 날이다(화면 `지난 금요일 뒤로 새 공고가 없어요`). 활성 열린 공고
     * snapshot에 남은 공고의 처음 보인 날 가운데 오늘 앞의 가장 늦은 날이고, 없으면 null이다.
     */
    recent: z.strictObject({
      ...intakeTodayRecentBase,
      rows: z.array(intakeTodayNoticeRowSchema).max(intakeTodayRecentRows),
      lastNoticeDay: kstDateTextSchema.nullable(),
    }).optional(),
    itemCounts: intakeTodayItemCountsSchema.optional(),
  }),
  intakeTodayBaseResponseSchema.safeExtend({
    kind: z.literal("results"),
    rows: z.array(intakeTodayResultRowSchema).max(intakeTodayPageSize),
    recent: z.strictObject({
      ...intakeTodayRecentBase,
      rows: z.array(intakeTodayResultRowSchema).max(intakeTodayRecentRows),
    }).optional(),
    winners: intakeTodayWinnersSchema.optional(),
  }),
]).meta({ id: "IntakeTodayV1Response" });
export type IntakeTodayV1Response = z.infer<typeof intakeTodayV1ResponseSchema>;
