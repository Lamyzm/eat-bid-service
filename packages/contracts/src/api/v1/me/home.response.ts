/**
 * @module 책임: 홈 한 화면이 읽는 계정 사실(`getMyHome`)의 공개 응답 — 머리(다음 개찰·오늘 내 개찰·증거 기간 숫자), 이번 달 내 개찰, 마감 임박
 * 넣을 공고, eatbid 값이었다면 낙찰된 공고, 월별 결과, 상황과 새로 나온 결과, 내 참가제한지역, 근거 — 를 소유한다(ADR 0129 결정 1, PDR-0035 결정 3·4).
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { percentagePointDifferenceWireSchema } from "../../../values/rate";
import { auctionLedgerOutcomeSchema, auctionLedgerOwnBidSchema, auctionLedgerReplaySchema } from "./auction-ledger.response";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "./business.resource";
import { myResultFiguresSchema } from "./result-periods.response";

/** 이번 달 내 개찰에 싣는 줄 상한이다. 성수기 한 달 사업장 10곳이 수백 줄이라 넉넉히 두고, 넘으면 `total`과 `days`가 잘린 것을 알린다. */
export const maxMyHomeMonthRows = 1000;
/** 새로 나온 결과·eatbid 값이었다면 낙찰된 공고에 싣는 줄 상한이다. 화면은 앞의 몇 줄만 보이고 나머지는 `total`로 센다. */
export const maxMyHomeListRows = 20;
/** 마감 임박 넣을 공고에 싣는 공고 수다. 홈 판 높이에 맞춘 수이고 전체 목록은 넣을 공고 화면이 보인다. */
export const maxMyHomeClosingRows = 6;
/** 월별 결과가 싣는 달 수다. 증거 기간 넉 달과 이번 달이다(PDR-0035 결정 3). */
export const myHomeResultMonths = 5;

const organizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  /** 기관 코드에 매달린 가장 나중 관측 라벨이다. 이름은 정체성이 아니다(AGENTS 2). */
  label: z.string().min(1).max(200).nullable(),
});

/**
 * 개찰한 줄의 사실이다. 결과 말·내 값·결과·다시 계산한 값은 결과 장부(`include=replay`)와 같은 schema·같은 규칙이라 같은 공고·같은 사업장이면
 * 장부와 같은 값이다.
 *
 * - `rank`: eaT가 매긴 개찰 순위 중 이 업체의 가장 앞 순위이고 `of`는 명단 줄 수다. 명단에 이 업체 줄이 없거나 원천이 순위를 주지 않았으면 null이다.
 * - `publishedAt`: 우리 수집이 이 결과(명단)를 처음 실은 시각이다(ADR 0121 결정 4의 수집 표지). eaT가 명단을 올린 시각이 아니다. 명단이 아직
 *   없거나, 처음 실린 시각을 모르는 지난 회차(백필·재처리)면 null이다.
 */
export const myHomeOpenedStateSchema = z.strictObject({
  kind: z.literal("opened"),
  result: myAuctionLedgerResultSchema,
  own: auctionLedgerOwnBidSchema.nullable(),
  rank: z.strictObject({ rank: nonNegativeCountSchema, of: nonNegativeCountSchema }).nullable(),
  outcome: auctionLedgerOutcomeSchema,
  replay: auctionLedgerReplaySchema,
  publishedAt: instantTextSchema.nullable(),
}).meta({ id: "MyHomeOpenedState" });

/**
 * 홈 줄 하나(공고 × 사업장)다. 아직 개찰하지 않은 줄은 확장이 넣은 금액을 관측한 공고뿐이고 결과 말이 없다 — 개찰 전 줄을 결과 union에 섞지
 * 않는 장부 규칙(#1113)과 같다.
 */
export const myHomeRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: organizationSchema,
  title: z.string().min(1).max(500).nullable(),
  state: z.discriminatedUnion("kind", [myHomeOpenedStateSchema, z.strictObject({ kind: z.literal("before-opening") })]),
}).meta({ id: "MyHomeRow" });

/**
 * 머리 왼쪽 `다음 개찰까지`다. 지금 뒤로 가장 먼저 개찰하는 내 공고의 시각과 그 시각에 개찰하는 공고 수(사업장이 여럿 넣어도 공고 하나는 1건),
 * 대표 공고(같은 시각 공고 중 id가 가장 작은 것)다. 오늘 개찰이 남지 않았으면 다음 개찰일의 첫 시각이다.
 *
 * 개찰 전 공고는 명단이 없어 확장이 넣은 금액을 관측한 공고만 안다. 앞으로 31일 안에 그런 공고가 없으면 `none`이다.
 */
export const myHomeNextOpeningSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("scheduled"),
    openedAt: instantTextSchema,
    day: kstDateTextSchema,
    today: z.boolean(),
    auctionCount: nonNegativeCountSchema,
    representative: z.strictObject({ auctionId: positiveBigintTextSchema, organization: organizationSchema }),
  }),
  z.strictObject({ kind: z.literal("none") }),
]).meta({ id: "MyHomeNextOpening" });

/**
 * 오늘(KST) 내 개찰이다. 줄은 이미 개찰한 공고와 오늘 늦게 개찰할 공고를 함께 싣고 개찰 이른 순이다. 셈은 셋으로 나눈다 — 결과가 나온 줄,
 * 개찰했지만 명단이 아직 없는 줄(`rosterPending`), 아직 개찰하지 않은 줄. 셋의 합이 `total`이다. `businesses`는 같은 `total`을 사업장마다 낸다.
 */
export const myHomeTodaySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    total: nonNegativeCountSchema,
    resulted: nonNegativeCountSchema,
    rosterPending: nonNegativeCountSchema,
    beforeOpening: nonNegativeCountSchema,
    businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, total: nonNegativeCountSchema })).max(maxRegisteredBusinesses),
    rows: z.array(myHomeRowSchema).max(maxMyHomeMonthRows),
  }),
  z.strictObject({ kind: z.literal("empty") }),
]).meta({ id: "MyHomeToday" });

/**
 * 머리 오른쪽의 증거 숫자 — 이번 달 앞의 끝난 넉 달의 넣은 공고·실제 낙찰·eatbid 값이었다면 낙찰이다(PDR-0035 결정 3). 셈은 결과 기간 집계
 * (`getMyResultPeriods`)와 같은 함수라 같은 기간이면 결과 화면과 같은 숫자다. 실제 낙찰은 값이 있었는지와 상관없이 세고, eatbid 값이었다면은
 * 재생 값이 있는 공고만 센다(PDR-0034). `businesses`는 같은 숫자를 사업장마다 낸다.
 *
 * 회차 요약 build가 아직 없으면 `no-rounds`다 — 0건과 다르다.
 */
export const myHomeEvidenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("counted"),
    fromMonth: kstMonthTextSchema,
    throughMonth: kstMonthTextSchema,
    figures: myResultFiguresSchema,
    businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, figures: myResultFiguresSchema })).max(maxRegisteredBusinesses),
  }),
  z.strictObject({ kind: z.literal("no-rounds") }),
]).meta({ id: "MyHomeEvidence" });

/**
 * 이번 달 내 개찰이다. 달 첫날부터 지금까지 개찰한 줄과 달 끝까지 개찰할 줄이고 개찰 늦은 순이다. `days`는 개찰했거나 개찰할 날마다의 줄 수이고
 * 줄 상한과 상관없이 다 센다. 줄이 상한에서 잘렸으면 `total`이 `rows` 수보다 크다 — 잘릴 때는 늦은 줄(앞으로 개찰할 줄과 오늘에 가까운 줄)이 남는다.
 */
export const myHomeMonthSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    month: kstMonthTextSchema,
    total: nonNegativeCountSchema,
    days: z.array(z.strictObject({ day: kstDateTextSchema, count: nonNegativeCountSchema })).max(31),
    rows: z.array(myHomeRowSchema).max(maxMyHomeMonthRows),
  }),
  z.strictObject({ kind: z.literal("empty"), month: kstMonthTextSchema }),
]).meta({ id: "MyHomeMonth" });

/** 열린 공고의 기관이다. 글자 상한은 열린 공고 목록(`openAuctionRowSchema`)과 같다 — 같은 원천 값을 더 좁게 받으면 긴 이름 하나에 홈 전체가 깨진다. */
const closingOrganizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  label: z.string().min(1).max(512).nullable(),
});

/**
 * 마감 임박 넣을 공고 하나다. 금액을 싣지 않는다 — 금액을 보이면 화면 장부·공고 배정 대상이 된다(ADR 0068·0071, ADR 0129 결정 1).
 * `closesOn`은 마감 시각의 KST 날짜, `daysLeft`는 오늘부터 그 날짜까지의 날 수(0이면 오늘 마감)다. `businessIds`는 이 공고의 참가제한지역을 받은
 * 고른 사업장이다.
 */
export const myHomeClosingAuctionSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  organization: closingOrganizationSchema.nullable(),
  title: z.string().min(1).max(512).nullable(),
  itemLabel: z.string().min(1).max(512).nullable(),
  closesAt: instantTextSchema,
  closesOn: kstDateTextSchema,
  daysLeft: nonNegativeCountSchema,
  businessIds: z.array(positiveBigintTextSchema).max(maxRegisteredBusinesses),
}).meta({ id: "MyHomeClosingAuction" });

/**
 * 마감 임박 넣을 공고다. 대상은 넣을 공고(`getMyBidBoard`, 사업장 지역 기준)와 같은 정의 — 고른 사업장의 참가제한지역에서 마감 전인 하한율 90·88
 * 공고 — 이고, 그중 오늘부터 7일(KST) 안에 마감하는 공고를 마감 이른 순으로 앞에서 몇 건만 싣는다. 목록은 넣을 공고와 같은 한 쪽(마감 이른 순
 * 100건)을 읽는다. `total`은 그 쪽에서 센 수라 100을 넘지 않고, 7일 안 공고가 더 있으면 `truncated`가 참이다(화면은 `100건 넘음`처럼 쓴다).
 *
 * - `empty`: 7일 안에 마감하는 공고가 없다.
 * - `no-areas`: 고른 사업장에 참가제한지역이 하나도 없다(지난 투찰도 운영자 지정도 없음) — 넣을 공고 화면도 빈다.
 */
export const myHomeClosingSoonSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    closesBeforeDate: kstDateTextSchema,
    total: nonNegativeCountSchema,
    truncated: z.boolean(),
    rows: z.array(myHomeClosingAuctionSchema).max(maxMyHomeClosingRows),
  }),
  z.strictObject({ kind: z.literal("empty"), closesBeforeDate: kstDateTextSchema }),
  z.strictObject({ kind: z.literal("no-areas") }),
]).meta({ id: "MyHomeClosingSoon" });

/**
 * eatbid 값이었다면 낙찰된 공고 — 증거 기간 안에서 실제로는 낙찰하지 못했지만 다시 계산한 값이었다면 낙찰했을 줄이다. 개찰 늦은 순이고
 * `total`은 상한과 상관없는 전체 수다. `closest`는 그중 낙찰 값과 다시 계산한 값의 차(낙찰 값 − eatbid 값, 기초금액 대비 %p)가 가장 작은 줄 —
 * 화면의 `가장 아까웠던 공고` — 이고, 낙찰 값을 모르는 줄은 고르지 않는다.
 *
 * 기간 안에 다시 계산한 값이 있는 공고가 하나도 없으면 `no-replay`다 — "eatbid 값이었어도 0건"과 다르다.
 */
export const myHomeReplayWinsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    fromMonth: kstMonthTextSchema,
    throughMonth: kstMonthTextSchema,
    total: nonNegativeCountSchema,
    closest: z.strictObject({
      auctionId: positiveBigintTextSchema,
      businessId: positiveBigintTextSchema,
      gap: percentagePointDifferenceWireSchema,
    }).nullable(),
    rows: z.array(myHomeRowSchema).max(maxMyHomeListRows),
  }),
  z.strictObject({ kind: z.literal("no-replay"), fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
]).meta({ id: "MyHomeReplayWins" });

/** 월별 결과 — 증거 기간 넉 달과 이번 달(지금까지)의 숫자다. 결과 기간 집계와 같은 셈이다. 오래된 달부터다. */
export const myHomeMonthlySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("counted"),
    months: z.array(z.strictObject({ month: kstMonthTextSchema, figures: myResultFiguresSchema })).max(myHomeResultMonths),
  }),
  z.strictObject({ kind: z.literal("no-rounds") }),
]).meta({ id: "MyHomeMonthly" });

/**
 * 홈의 상황이다(PDR-0035 결정 4). 우선순위는 ② 결과 새로 나옴 > ① 개찰 날 > ③ 개찰 없는 날이다.
 *
 * - `new-results`(②): 마지막으로 확인한 뒤 우리 수집이 새로 실은 내 결과가 있다. `rows`는 발행 늦은 순이고 `latestPublishedAt`은 그중 가장 늦은
 *   발행 시각이다 — 화면은 이 값을 `markMyResultsSeen`의 `seenThrough`로 보낸다(ADR 0129 결정 2). 브라우저 시각을 보내면 홈을 읽은 뒤 들어온
 *   결과가 보이지도 않은 채 확인 처리된다.
 * - `opening-day`(①): 새 결과가 없고 오늘 내 개찰이 있다.
 * - `no-opening`(③): 새 결과가 없고 오늘 내 개찰이 없다.
 *
 * 상황과 새 결과는 사업장 고르기(`businessId`)와 상관없이 계정의 활성 사업장 전부로 센다. '확인함' 커서가 workspace·사람마다 하나라, 고른 사업장만
 * 세면 고르지 않은 사업장의 결과가 보이지 않은 채 확인 처리된다. 그래서 `rows`에는 고르지 않은 사업장의 줄도 있다.
 * 새 결과는 홈이 읽는 기간(증거 기간 첫 달부터 지금까지)의 줄에서 센다. 한 번도 확인하지 않은 사람은 오늘(KST) 0시 뒤에 나온 결과를 새 결과로 본다.
 */
export const myHomeSituationSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("new-results"),
    total: nonNegativeCountSchema,
    latestPublishedAt: instantTextSchema,
    rows: z.array(myHomeRowSchema).max(maxMyHomeListRows),
  }),
  z.strictObject({ kind: z.literal("opening-day") }),
  z.strictObject({ kind: z.literal("no-opening") }),
]).meta({ id: "MyHomeSituation" });

/**
 * 홈 한 화면의 계정 사실이다. 전국 현황판(공개 사실)은 싣지 않는다 — 화면이 `listTodayIntake`·`getIntakeStatus`로 따로 읽고, 내 지역 보기의
 * 거름 목록은 여기의 `eligibilityAreaIds`(고른 사업장이 받은 eaT 참가제한지역 code value id)로 보낸다(ADR 0129 결정 1).
 *
 * - 칸마다 `kind`가 있다. 한 칸의 원천이 비면 그 칸만 빈 상태이고 나머지 칸은 그대로다. 요청 자체의 실패는 Problem 하나다.
 * - 기간은 서버가 정한다. `today`·`month`는 서버 시계의 KST 날짜·달이고, 화면은 기간을 다시 셈하지 않는다.
 * - 줄의 사업장은 숫자 id다. 사업장 이름은 사업장 목록(`listMyBusinesses`, `include=supplier-label`)이 소유한다.
 * - 앞으로 넣을 값(eatbid 값)은 싣지 않는다. 지난 결과와 다시 계산한 값은 이용권과 상관없이 싣는다(#1150).
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 build, 재생 성적 build, 열린 공고 build. 표본 수는 숫자마다의 `entered`·`compared`와 칸의 `total`이다.
 */
export const myHomeV1ResponseSchema = z.strictObject({
  today: kstDateTextSchema,
  month: kstMonthTextSchema,
  /** 홈이 다룬 사업장이다. 원본 업체로 이어지지 않은 사업장은 명단 줄이 없고 `linked`가 거짓이다 — 0건을 미참여로 읽지 않게 한다. */
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() })).max(maxRegisteredBusinesses),
  situation: myHomeSituationSchema,
  nextOpening: myHomeNextOpeningSchema,
  todayOpenings: myHomeTodaySchema,
  evidence: myHomeEvidenceSchema,
  thisMonth: myHomeMonthSchema,
  closingSoon: myHomeClosingSoonSchema,
  replayWins: myHomeReplayWinsSchema,
  monthly: myHomeMonthlySchema,
  /** 오늘 수집 `eligibilityArea` 거름이 받는 상한과 같다 — 화면이 이 목록을 그대로 보낸다. */
  eligibilityAreaIds: z.array(positiveBigintTextSchema).max(maxEligibilityAreaSelection),
  basis: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 회차 요약 활성 build다. 없으면 null이고 결과 칸은 `no-rounds`·빈 상태다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 성적 build가 없거나 값을 물을 공고가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    /** 마감 임박 공고를 읽은 열린 공고 활성 build다. 읽지 않았거나 아직 없으면 null이다. */
    openAuctionBuildId: positiveBigintTextSchema.nullable(),
  }),
}).meta({ id: "MyHomeV1Response" });

export type MyHomeRowWire = z.output<typeof myHomeRowSchema>;
export type MyHomeOpenedStateWire = z.output<typeof myHomeOpenedStateSchema>;
export type MyHomeNextOpeningWire = z.output<typeof myHomeNextOpeningSchema>;
export type MyHomeTodayWire = z.output<typeof myHomeTodaySchema>;
export type MyHomeEvidenceWire = z.output<typeof myHomeEvidenceSchema>;
export type MyHomeMonthWire = z.output<typeof myHomeMonthSchema>;
export type MyHomeClosingAuctionWire = z.output<typeof myHomeClosingAuctionSchema>;
export type MyHomeClosingSoonWire = z.output<typeof myHomeClosingSoonSchema>;
export type MyHomeReplayWinsWire = z.output<typeof myHomeReplayWinsSchema>;
export type MyHomeMonthlyWire = z.output<typeof myHomeMonthlySchema>;
export type MyHomeSituationWire = z.output<typeof myHomeSituationSchema>;
export type MyHomeV1Response = z.output<typeof myHomeV1ResponseSchema>;
