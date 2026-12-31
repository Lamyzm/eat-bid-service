/**
 * @module 책임: 홈 한 화면이 읽는 계정 사실(`getMyHome`)의 공개 응답 — 사업장과 확장 연결, 새로 나온 결과, 개찰 날(오늘 또는 다음 개찰일)의
 * 시간대와 줄, 이번 달 내 개찰, 놓쳤지만 eatbid면 낙찰, 근거 — 를 소유한다(ADR 0129 결정 1, PDR-0038 결정 1·9). 펼침판 홈 다섯 칸 가운데 계정
 * 칸 넷의 기본 모습만 싣는다 — 펼친 칸의 자료와 전국 칸은 다른 operation이 낸다.
 *
 * v2인 까닭: 펼침판(PDR-0038)이 v1 응답의 칸(다음 개찰·오늘 내 개찰·증거 숫자)을 개찰 날·공고 단위 숫자로 바꿨다. 이미 있던 operation의 필수 key를
 * 바꾸면 배포 중 옛 web·새 server가 섞일 때 한쪽이 응답을 거부하므로(time-and-value-contracts §7) 새 operation으로 낸다. v1은 web 소비처가 없어 함께 걷었다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { collectedResultsSchema } from "../../../values/mart-lineage";
import { moneyWireSchema } from "../../../values/money";
import { auctionLedgerOutcomeSchema, auctionLedgerOwnBidSchema, auctionLedgerReplaySchema, auctionLedgerValueSchema } from "../../v1/me/auction-ledger.response";
import { myAuctionLedgerResultSchema } from "../../v1/me/auction-ledger-mine.response";
import { maxRegisteredBusinesses } from "../../v1/me/business.resource";
import { myResultFiguresSchema } from "../../v1/me/result-periods.response";

/** 개찰 날·이번 달 칸에 싣는 줄 상한이다. 성수기 한 달 사업장 10곳이 수백 줄이라 넉넉히 두고, 넘으면 `total`이 잘린 것을 알린다. `closingToday`도 같은 상한을 쓴다. */
export const maxMyHomeMonthRows = 1000;
/** 새로 나온 결과에 싣는 줄 상한이다. 화면은 앞의 몇 줄만 보이고 나머지는 `total`로 센다. */
export const maxMyHomeListRows = 20;
/** 놓쳤지만 eatbid면 낙찰의 달 수다. 이번 달까지 12달이다. */
export const myHomeReplayMonths = 12;

const organizationSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  /** 기관 코드에 매달린 가장 나중 관측 라벨이다. 이름은 정체성이 아니다(AGENTS 2). */
  label: z.string().min(1).max(200).nullable(),
});

/** 낙찰 업체다. 업체 id가 묶는 열쇠이고 이름은 표시용 관측 라벨이라 없을 수 있다(AGENTS 2). 우리 고객인지는 싣지 않는다(PDR-0020 결정 2). */
export const myHomeWinnerSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  name: z.string().min(1).max(512).nullable(),
}).meta({ id: "MyHomeWinner" });

/**
 * 개찰한 줄의 사실이다. 결과 말·내 값·결과·다시 계산한 값은 결과 장부(`include=replay`)와 같은 schema·같은 규칙이라 같은 공고·같은 사업장이면
 * 장부와 같은 값이다.
 *
 * - `rank`: eaT가 매긴 개찰 순위 중 이 업체의 가장 앞 순위이고 `of`는 명단 줄 수다. 명단에 이 업체 줄이 없거나 원천이 순위를 주지 않았으면 null이다.
 * - `floor`: 이 공고 하한 값(하한율을 기초금액 대비 %·원으로 옮긴 값)이다. 장부 줄의 `floor`와 같은 셈이고, 옮길 수 없으면 null이다. 화면은 하한·
 *   낙찰·내 값·eatbid 값을 한 선 위에 그린다.
 * - `winner`: 낙찰 업체다. 낙찰이 아니거나 낙찰 업체를 확인하지 못했으면 null이다 — 명단 줄은 eaT 낙찰 결정만 보고, 확장 관측 줄은 결정이
 *   없을 때 하한 위 최저 업체가 하나뿐이면 그 업체로 본다(장부 `winner-party`와 같다).
 * - `publishedAt`: 우리 수집이 이 결과(명단)를 처음 실은 시각이다(ADR 0121 결정 4의 수집 표지). eaT가 명단을 올린 시각이 아니다. 명단이 아직
 *   없거나, 처음 실린 시각을 모르는 지난 회차(백필·재처리)면 null이다.
 */
export const myHomeOpenedStateSchema = z.strictObject({
  kind: z.literal("opened"),
  result: myAuctionLedgerResultSchema,
  own: auctionLedgerOwnBidSchema.nullable(),
  rank: z.strictObject({ rank: nonNegativeCountSchema, of: nonNegativeCountSchema }).nullable(),
  outcome: auctionLedgerOutcomeSchema,
  floor: auctionLedgerValueSchema.nullable(),
  winner: myHomeWinnerSchema.nullable(),
  replay: auctionLedgerReplaySchema,
  publishedAt: instantTextSchema.nullable(),
}).meta({ id: "MyHomeOpenedState" });

/**
 * 아직 개찰하지 않은 줄의 사실이다. 개찰 전 공고는 명단이 없어 크롬 확장이 넣은 금액을 관측한 공고만 안다.
 *
 * - `submitted`: 확장이 이 사업장의 eaT 화면에서 본 넣은 금액과 그 기초금액 대비 %다. 내 기록이라 이용권과 상관없이 싣는다(PDR-0038 결정 4).
 *   기초금액이 0이면 %를 셀 수 없어 null이다. eatbid 값이 아니다.
 * - `listedBidCount`: eaT 목록이 보인 참여 수(`BID_CNT`)의 마감 전 마지막 관측과 그 시각이다. 우리가 세지 않는다. 열린 공고 스냅숏(7일 보관)에
 *   관측이 없으면 null이다.
 */
export const myHomeBeforeOpeningStateSchema = z.strictObject({
  kind: z.literal("before-opening"),
  submitted: auctionLedgerValueSchema.nullable(),
  listedBidCount: z.strictObject({ count: nonNegativeCountSchema, observedAt: instantTextSchema }).nullable(),
}).meta({ id: "MyHomeBeforeOpeningState" });

/**
 * 홈 줄 하나(공고 × 사업장)다. 개찰 전 줄을 결과 union에 섞지 않는 장부 규칙(#1113)과 같다. `itemLabel`은 공고가 적은 품목 라벨 관측이고 품목
 * 코드가 아니다(없으면 null).
 */
export const myHomeRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  organization: organizationSchema,
  title: z.string().min(1).max(500).nullable(),
  itemLabel: z.string().min(1).max(512).nullable(),
  state: z.discriminatedUnion("kind", [myHomeOpenedStateSchema, myHomeBeforeOpeningStateSchema]),
}).meta({ id: "MyHomeRow" });

/** 홈 줄에 공고의 마감 시각을 더한 것이다. 마감과 개찰은 다른 시각이고, eaT 공고는 대개 마감 한 시간 뒤에 개찰한다. */
export const myHomeClosingRowSchema = myHomeRowSchema.safeExtend({ closesAt: instantTextSchema }).meta({ id: "MyHomeClosingRow" });

/**
 * 개찰 날 — 홈 `다음 개찰까지` 칸이다. 오늘(KST) 내 개찰이 있으면 오늘, 없으면 앞으로 31일 안의 다음 개찰일이다(개찰 없는 날의 `내일 9시`).
 *
 * - 숫자는 공고 단위다(PDR-0038 결정 9). `auctionCount` = `resulted` + `rosterPending` + `beforeOpening`이고, 한 공고에 여러 사업장이 넣어도 1건이다.
 *   한 공고에 개찰 전 줄과 개찰한 줄이 함께 있으면 개찰한 쪽으로 센다.
 * - `hours`는 개찰 시각을 KST 시로 내림해 묶은 공고 수다. 시마다 `resulted` + `rosterPending` + `beforeOpening` = `auctionCount`이고(시계 구슬의 세
 *   모양), 이른 시부터이며 공고가 없는 시는 싣지 않는다.
 * - `next`는 지금 뒤로 가장 먼저 개찰하는 내 공고 시각과 그 시각 공고 수다. 오늘 내 공고가 있으면 자정까지 `day`는 오늘이고, 오늘 마지막 개찰이
 *   지나면 `next`는 다른 날이어도 31일 안의 다음 개찰이다(화면의 `내일 9시`). 31일 안에 없을 때만 null이다.
 * - 확장을 연결하지 않은 계정은 개찰 전 공고를 모르므로 `beforeOpening`이 0이고 줄은 개찰한 공고뿐이다(화면은 `오늘 내 결과`로 쓴다).
 */
export const myHomeOpeningDaySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    day: kstDateTextSchema,
    today: z.boolean(),
    auctionCount: nonNegativeCountSchema,
    resulted: nonNegativeCountSchema,
    rosterPending: nonNegativeCountSchema,
    beforeOpening: nonNegativeCountSchema,
    hours: z.array(z.strictObject({
      hour: z.number().int().min(0).max(23),
      auctionCount: nonNegativeCountSchema,
      resulted: nonNegativeCountSchema,
      rosterPending: nonNegativeCountSchema,
      beforeOpening: nonNegativeCountSchema,
    })).max(24),
    next: z.strictObject({ openedAt: instantTextSchema, day: kstDateTextSchema, auctionCount: nonNegativeCountSchema }).nullable(),
    rows: z.array(myHomeRowSchema).max(maxMyHomeMonthRows),
  }),
  z.strictObject({ kind: z.literal("none") }),
]).meta({ id: "MyHomeOpeningDay" });

/**
 * 이번 달 내 개찰 — 홈 `이번 달 낙찰` 칸이다. 달 첫날부터 지금까지 개찰한 공고의 숫자(공고 단위)와 날마다의 숫자, 달 끝까지의 줄이다.
 * 숫자는 홈 줄에서 결과 기간 집계와 같은 셈으로 세고 아직 개찰하지 않은 공고는 넣지 않는다. 화면의 `개찰 N건 중`은 `won` + `aboveFloor` +
 * `belowFloor`이다. 지난달 날짜별 숫자는 결과 기간 집계의 `daysOfMonth`가 같은 셈으로 낸다. 줄은 개찰 늦은 순이고 상한에서 잘렸으면
 * `total`(줄 수)이 `rows` 수보다 크다.
 */
export const myHomeMonthSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    month: kstMonthTextSchema,
    figures: myResultFiguresSchema,
    days: z.array(z.strictObject({ day: kstDateTextSchema, figures: myResultFiguresSchema })).max(31),
    total: nonNegativeCountSchema,
    rows: z.array(myHomeRowSchema).max(maxMyHomeMonthRows),
  }),
  z.strictObject({ kind: z.literal("empty"), month: kstMonthTextSchema }),
]).meta({ id: "MyHomeMonth" });

/**
 * 견준 공고에서 센 실제 낙찰과 eatbid 값이었다면의 낙찰이다. 모두 공고 단위다(PDR-0038 결정 9).
 *
 * - `compared`: 내 사업장 줄 가운데 하나라도 그 달 선정 방식의 다시 계산한 값이 있는 공고다(PDR-0034).
 * - `won`·`wonAmount`: 그 가운데 실제로 낙찰한 공고와 내가 낸 낙찰 금액의 합이다. 낙찰했지만 금액을 모르는 공고는 수에만 든다.
 * - `replayWon`·`replayAmount`: 그 가운데 다시 계산한 값이었다면 낙찰인 공고와 그 값 금액(기초금액 × 그 값, 장부의 원 단위 올림)의 합이다. 실제
 *   결과와 상관없이 센다. 한 공고에서 여러 사업장의 값이 모두 낙찰이면 가장 낮은 값 하나만 센다.
 * - `missed`: `compared` − `won`, 곧 내 사업장 어느 곳도 낙찰하지 못한 공고다.
 * - `replayWonMissed`·`replayAmountMissed`: 놓친 공고 가운데 다시 계산한 값이었다면 낙찰인 공고와 금액 합 — 화면의 `놓쳤지만 eatbid면 낙찰`이다.
 */
export const myHomeReplayFiguresSchema = z.strictObject({
  compared: nonNegativeCountSchema,
  won: nonNegativeCountSchema,
  wonAmount: moneyWireSchema,
  replayWon: nonNegativeCountSchema,
  replayAmount: moneyWireSchema,
  missed: nonNegativeCountSchema,
  replayWonMissed: nonNegativeCountSchema,
  replayAmountMissed: moneyWireSchema,
}).meta({ id: "MyHomeReplayFigures" });

/**
 * 놓쳤지만 eatbid면 낙찰 — 이번 달까지 12달의 숫자와 달마다의 숫자다(오래된 달부터). 그 달 선정 방식 하나의 값이다 — 방식마다(K2·B0·V6)의 숫자와
 * 놓친 공고 목록은 값 방식 집계(#1241)가 낸다.
 *
 * 기간 안에 다시 계산한 값이 있는 공고가 하나도 없으면 `no-replay`다 — "eatbid 값이었어도 0건"과 다르다.
 */
export const myHomeReplayWinsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("counted"),
    fromMonth: kstMonthTextSchema,
    throughMonth: kstMonthTextSchema,
    figures: myHomeReplayFiguresSchema,
    months: z.array(z.strictObject({ month: kstMonthTextSchema, figures: myHomeReplayFiguresSchema })).max(myHomeReplayMonths),
  }),
  z.strictObject({ kind: z.literal("no-replay"), fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
]).meta({ id: "MyHomeReplayWins" });

/**
 * 홈의 새 결과다 — 화면은 `이번 달 낙찰` 칸에 `새 결과 N건`으로 보이고, 그 칸을 펼치면 확인한 것으로 저장한다(PDR-0038 확인 7, ADR 0129 결정 2).
 *
 * - `new-results`: 마지막으로 확인한 뒤 우리 수집이 새로 실은 내 결과가 있다. `total`은 공고 수이고 `seenThrough`는 이 시각 뒤에 실린 결과를
 *   새 결과로 셌다는 기준이다 — `rows`가 상한에서 잘려도 화면이 다른 칸의 줄을 `publishedAt`과 견줘 `새 결과`를 붙인다. `rows`는 발행 늦은
 *   순이고 `latestPublishedAt`은 그중 가장 늦은 발행 시각이다 — 화면은 이 값을 `markMyResultsSeen`의 `seenThrough`로 보낸다. 브라우저 시각을 보내면 홈을 읽은 뒤 들어온 결과가
 *   보이지도 않은 채 확인 처리된다.
 * - `opening-day`: 새 결과가 없고 오늘 내 개찰이 있다. `no-opening`: 새 결과가 없고 오늘 내 개찰이 없다.
 *
 * 새 결과는 사업장 고르기(`businessId`)와 상관없이 계정의 활성 사업장 전부로 센다. '확인함' 커서가 workspace·사람마다 하나라, 고른 사업장만
 * 세면 고르지 않은 사업장의 결과가 보이지 않은 채 확인 처리된다. 그래서 `rows`에는 고르지 않은 사업장의 줄도 있고, 화면은 `전체 사업장`일 때만
 * `새 결과 N건`을 보이고 확인 처리한다.
 * 새 결과는 홈이 읽는 기간(지난달 첫날부터 지금까지)의 줄에서 센다. 한 번도 확인하지 않은 사람은 오늘(KST) 0시 뒤에 나온 결과를 새 결과로 본다.
 */
export const myHomeSituationSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("new-results"),
    total: nonNegativeCountSchema,
    seenThrough: instantTextSchema,
    latestPublishedAt: instantTextSchema,
    rows: z.array(myHomeRowSchema).max(maxMyHomeListRows),
  }),
  z.strictObject({ kind: z.literal("opening-day") }),
  z.strictObject({ kind: z.literal("no-opening") }),
]).meta({ id: "MyHomeSituation" });

/**
 * 고른 사업장이 최근 1년(이번 달까지 12달, 놓쳤지만 eatbid면 낙찰과 같은 기간)에 넣은 공고가 가장 많은 공고지역 시도다(#1182). 명단에 이름이 있는
 * 공고를 한 건씩 세고 — 사업장 여럿이 넣은 공고도 한 건이다 — 수가 같으면 시도 코드값 id가 작은 쪽이다. eaT **공고지역**(학교 소재지) 체계이고
 * 참가제한지역이 아니다(AGENTS 6). `auctionCount`는 그 시도의 공고 수, `countedAuctions`는 시도를 읽은 공고 전체 수다(표본, AGENTS 7).
 */
export const myHomeRegionSchema = z.strictObject({
  sido: codeReferenceSchema,
  auctionCount: nonNegativeCountSchema,
  countedAuctions: nonNegativeCountSchema,
}).meta({ id: "MyHomeRegion" });

/**
 * 홈 한 화면의 계정 사실이다. 전국 칸(공개 사실)은 싣지 않는다 — 화면이 `getIntakeRegionCounts`·`listIntakeFeed`·`getIntakeStatus`로 따로 읽는다(ADR 0129 결정 1).
 * 마감 임박 넣을 공고는 넣을 공고 화면의 `오늘 마감`으로, 월별 결과는 결과 화면으로 옮겨 v2에서 뺐다.
 *
 * - 칸마다 `kind`가 있다. 한 칸의 원천이 비면 그 칸만 빈 상태이고 나머지 칸은 그대로다. 요청 자체의 실패는 Problem 하나다.
 * - 기간은 서버가 정한다. `today`·`month`는 서버 시계의 KST 날짜·달이고, 화면은 기간을 다시 셈하지 않는다.
 * - 숫자는 공고 단위다(PDR-0038 결정 9). 사업장마다의 숫자는 결과 기간 집계(`getMyResultPeriods`)의 `businesses`가 낸다.
 * - 줄의 사업장은 숫자 id다. 사업장 이름은 사업장 목록(`listMyBusinesses`, `include=supplier-label`)이 소유한다.
 * - 앞으로 넣을 값(eatbid 값)은 싣지 않는다. 지난 결과와 다시 계산한 값, 확장이 본 내가 넣은 값은 이용권과 상관없이 싣는다(#1150, PDR-0038 결정 4).
 * - 근거(AGENTS 7): 산출 시각, 계산 판, 회차 요약 build, 재생 성적 build. 표본 수는 숫자마다의 `entered`·`compared`와 칸의 `total`이다.
 */
export const myHomeV2ResponseSchema = z.strictObject({
  today: kstDateTextSchema,
  month: kstMonthTextSchema,
  /**
   * 홈이 다룬 사업장이다. 원본 업체로 이어지지 않은 사업장은 명단 줄이 없고 `linked`가 거짓이다 — 0건을 미참여로 읽지 않게 한다.
   * `extensionConnectedAt`은 크롬 확장이 eaT에서 이 사업장을 처음 읽은 시각이다(PDR-0017 결정 3의 `연결됨`). 없으면 null(연결 전)이다.
   */
  businesses: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    linked: z.boolean(),
    extensionConnectedAt: instantTextSchema.nullable(),
  })).max(maxRegisteredBusinesses),
  situation: myHomeSituationSchema,
  openingDay: myHomeOpeningDaySchema,
  thisMonth: myHomeMonthSchema,
  replayWins: myHomeReplayWinsSchema,
  /** `include=region`을 보낸 요청에만 있다. 넣은 공고의 시도를 하나도 읽지 못했으면 null이다. */
  region: myHomeRegionSchema.nullable().optional(),
  /**
   * 오늘(`today`) 마감하는 공고에 내가 넣은 줄이고, 마감이 이른 줄부터다. 이미 마감한 공고와 아직 마감하지 않은 공고, 개찰 전과 후가 모두 있다. 홈의 다른 줄과
   * 같은 회차 요약에서 고르므로 요약에 없는 공고(기초금액이나 개찰 시각을 아직 모르는 공고)와 마감 시각을 관측하지 못한 공고는 없다. 상한을 넘으면 마감이 늦은
   * 줄부터 빠진다. `openingDay`는 개찰 날짜로 모으므로 두 묶음의 공고가 다를 수 있다. `include=closing-today`를 보낸 요청에만 있다(#1546).
   */
  closingToday: z.array(myHomeClosingRowSchema).max(maxMyHomeMonthRows).optional(),
  basis: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    /** 회차 요약 활성 build다. 없으면 null이고 결과 칸은 `no-rounds`·빈 상태다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 숫자가 담은 결과 수집의 범위다. `include=collected`를 보낸 요청에만 있고, 활성 build가 없으면 null이다. */
    collected: collectedResultsSchema.nullable().optional(),
    /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 성적 build가 없거나 값을 물을 공고가 없으면 null이다. */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
  }),
}).meta({ id: "MyHomeV2Response" });

export type MyHomeRowWire = z.output<typeof myHomeRowSchema>;
export type MyHomeClosingRowWire = z.output<typeof myHomeClosingRowSchema>;
export type MyHomeOpenedStateWire = z.output<typeof myHomeOpenedStateSchema>;
export type MyHomeBeforeOpeningStateWire = z.output<typeof myHomeBeforeOpeningStateSchema>;
export type MyHomeWinnerWire = z.output<typeof myHomeWinnerSchema>;
export type MyHomeOpeningDayWire = z.output<typeof myHomeOpeningDaySchema>;
export type MyHomeMonthWire = z.output<typeof myHomeMonthSchema>;
export type MyHomeReplayFiguresWire = z.output<typeof myHomeReplayFiguresSchema>;
export type MyHomeReplayWinsWire = z.output<typeof myHomeReplayWinsSchema>;
export type MyHomeRegionWire = z.output<typeof myHomeRegionSchema>;
export type MyHomeSituationWire = z.output<typeof myHomeSituationSchema>;
export type MyHomeV2Response = z.output<typeof myHomeV2ResponseSchema>;
