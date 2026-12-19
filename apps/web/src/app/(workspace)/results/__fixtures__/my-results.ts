// 결과 화면(확정 시안 core9) 표시 시험과 브라우저 fixture 서버가 함께 쓰는 합성 장부·내 지역 다른 공고 표본이다. 숫자·학교·업체 이름은 합성
// 값이며 실측이 아니다. "지금"은 넣을 공고 표본과 같은 날(2026-12-14 월) 11:20이다 — 오늘 묶음에 결과·명단 대기·접은 개찰 전이 함께 선다.
import type {
  MyAreaAwardRowWire,
  MyAreaAwardsV1Response,
  MyAuctionLedgerResult,
  MyAuctionLedgerRowWire,
  MyAuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

export function kst(date: string, time: string): string {
  return Temporal.PlainDateTime.from(`${date}T${time}`)
    .toZonedDateTime('Asia/Seoul')
    .toInstant()
    .toString();
}

export const RESULTS_TODAY = '2026-12-14';
export const RESULTS_NOW = kst(RESULTS_TODAY, '11:20');
export const RESULTS_MONTH = '2026-12';
export const RESULTS_BUILD_ID = '7301';
/** 계정 이용권이 시작한 달이다. 그 앞 달 장부는 이용권 밖(`pass: outside-pass`)이고 eatbid 값이 없다. */
export const RESULTS_PASS_FROM = '2026-12';
/** 내 지역 다른 공고 표본에서 참가제한지역이 옛 코드뿐인 사업장과 지역 미정 사업장이다. */
export const RESULTS_LEGACY_AREA_BUSINESS = '109';
export const RESULTS_UNSET_AREA_BUSINESS = '110';

const pct = (value: string) => ({ value, unit: 'percentage-points' as const });
const won = (amount: string) => ({ amount, currency: 'KRW' as const });
const value = (rate: string) => ({ rate: pct(rate), amount: won('1000000.00') });

const SCHOOLS = [
  '봉명중학교',
  '김해율산초등학교',
  '김해구산중학교',
  '김해여자중학교',
  '김해봉황초등학교',
  '김해신명초등학교',
  '김해활천초등학교',
  '삼정중학교',
  '내덕중학교',
  '대청초등학교',
  '장유고등학교',
  '수남중학교',
  '주동유치원',
  '장유중학교',
  '내동초등학교',
  '양산웅상중학교',
  '양산물금고등학교'
] as const;

const FIRMS = ['가온축산(주)', '나래푸드', '다솜유통', '라온식품', '마루미트', '바른축산'] as const;

const TODAY_TIMES = [
  '09:30',
  '10:00',
  '10:00',
  '10:00',
  '10:00',
  '11:00',
  '11:00',
  '13:00',
  '13:00',
  '14:00'
];
const DAY_TIMES = ['09:30', '10:00', '10:00', '11:00', '11:00', '13:00', '14:00'];

const CYCLE: readonly Exclude<MyAuctionLedgerResult, 'roster-pending'>[] = [
  'won',
  'above-floor',
  'below-floor',
  'above-floor',
  'failed',
  'above-floor',
  'below-floor',
  'unknown',
  'above-floor',
  'below-floor'
];

/** 2026-12-14부터 거꾸로 `days`일(주말 빼고)의 개찰 날이다. */
function openDays(days: number): readonly string[] {
  const start = Temporal.PlainDate.from(RESULTS_TODAY);
  return Array.from({ length: days }, (_unused, index) => start.subtract({ days: index }))
    .filter((day) => day.dayOfWeek < 6)
    .map((day) => day.toString());
}

function ledgerRow(input: {
  readonly auctionId: string;
  readonly businessId: string;
  readonly openedAt: string;
  readonly school: string;
  readonly result: MyAuctionLedgerResult;
  readonly seq: number;
  /** 공고 단위 값(낙찰 값·참여 수)을 정하는 공고 번호다. 같은 공고의 사업장 줄은 같은 값을 갖는다. */
  readonly auctionSeq: number;
  readonly receiving: boolean;
  readonly winnerName: string;
}): MyAuctionLedgerRowWire {
  const { result, seq } = input;
  const winning = `89.${String(400 + (input.auctionSeq % 7) * 37).padStart(3, '0')}0`;
  const ownRate =
    result === 'won'
      ? winning
      : result === 'below-floor'
        ? `88.${String(800 + (seq % 5) * 31).padStart(3, '0')}0`
        : `89.${String(640 + (seq % 9) * 29).padStart(3, '0')}0`;
  const outcome: MyAuctionLedgerRowWire['outcome'] =
    result === 'failed'
      ? { state: 'failed' }
      : result === 'unknown' || result === 'roster-pending'
        ? { state: 'undetermined' }
        : { state: 'awarded', winning: value(winning) };
  return {
    auctionId: input.auctionId,
    businessId: input.businessId,
    openedAt: input.openedAt,
    openedMonth: Temporal.Instant.from(input.openedAt)
      .toZonedDateTimeISO('Asia/Seoul')
      .toPlainDate()
      .toPlainYearMonth()
      .toString(),
    organization: { organizationId: String(500 + (seq % SCHOOLS.length)), label: input.school },
    displayBidNo: `E2612${String(input.auctionId).slice(-6)}-0`,
    title: '축산물 구매',
    baseAmount: won('12000000.00'),
    floorRate: pct('90.000'),
    floor: value('89.1000'),
    bidderCount: 40 + (input.auctionSeq % 50),
    outcome,
    own:
      result === 'roster-pending'
        ? { value: null, belowFloor: null, won: false }
        : { value: value(ownRate), belowFloor: result === 'below-floor', won: result === 'won' },
    eatbid: input.receiving
      ? {
          state: 'value',
          value: value(seq % 3 === 0 ? ownRate : winning),
          modelVersion: '207040fa1412'
        }
      : { state: 'none', reason: 'outside-pass' },
    winner: outcome.state === 'awarded' && result !== 'won' ? { name: input.winnerName } : null,
    result
  };
}

/**
 * 계정 사업장들의 지난 45일 장부 줄이다. 공고마다 사업장 하나가 넣고, 넷에 하나는 다음 사업장도 같은 공고에 넣는다(같은 공고 둘째 줄).
 * 값은 앞 세 사업장만 받는다. 오늘 11:00 공고는 명단 대기, 13:00·14:00 공고는 개찰 전이다 — 개찰 전 줄은 장부 응답이 `rows`가 아니라
 * `beforeOpening`에 싣는다(`myLedgerResponse`, #1113).
 */
export function myLedgerRows(businessIds: readonly string[]): readonly MyAuctionLedgerRowWire[] {
  const rows: MyAuctionLedgerRowWire[] = [];
  let seq = 0;
  for (const [dayIndex, day] of openDays(45).entries()) {
    const times = day === RESULTS_TODAY ? TODAY_TIMES : DAY_TIMES;
    for (const [index, time] of times.entries()) {
      const openedAt = kst(day, time);
      const auctionId = String(900_000 + dayIndex * 100 + index);
      const pending =
        Temporal.Instant.compare(
          Temporal.Instant.from(openedAt),
          Temporal.Instant.from(RESULTS_NOW)
        ) > 0 ||
        (day === RESULTS_TODAY && time === '11:00');
      const takers =
        businessIds.length > 1 && seq % 4 === 0
          ? [seq % businessIds.length, (seq + 1) % businessIds.length]
          : [seq % businessIds.length];
      const first: MyAuctionLedgerResult = pending
        ? 'roster-pending'
        : (CYCLE[seq % CYCLE.length] ?? 'unknown');
      for (const [order, taker] of takers.entries()) {
        const businessId = businessIds[taker] ?? '';
        rows.push(
          ledgerRow({
            auctionId,
            businessId,
            openedAt,
            school: SCHOOLS[seq % SCHOOLS.length] ?? '학교',
            // 같은 공고의 둘째 사업장은 낙찰이 아니다 — 한 공고를 두 사업장이 함께 딸 수 없다.
            // 유찰·결과 모름·명단 대기는 공고 단위라 둘째 사업장도 같다. 낙찰·하한 위·하한미달 공고의 둘째 사업장은 하한 위다.
            result:
              order === 0 || first === 'failed' || first === 'unknown' || first === 'roster-pending'
                ? first
                : 'above-floor',
            seq: seq + order,
            auctionSeq: seq,
            receiving: taker < 3,
            winnerName: FIRMS[seq % FIRMS.length] ?? '업체'
          })
        );
      }
      seq += 1;
    }
  }
  return rows;
}

const SUMMARY_KEYS: Readonly<
  Record<MyAuctionLedgerResult, keyof MyAuctionLedgerV1Response['summary']>
> = {
  won: 'won',
  'above-floor': 'aboveFloor',
  'below-floor': 'belowFloor',
  failed: 'failed',
  unknown: 'unknown',
  'roster-pending': 'rosterPending'
};

const keyOf = (row: MyAuctionLedgerRowWire) => `${row.auctionId}-${row.businessId}`;

export interface MyLedgerQuery {
  readonly businessIds: readonly string[];
  readonly allBusinessIds: readonly string[];
  readonly month: string | null;
  readonly result: MyAuctionLedgerResult | null;
  readonly cursor: string | null;
  readonly ids: readonly string[];
  /** `include=before-opening`을 보냈다. 첫 쪽(쪽 키·다시 읽기 없음)에만 개찰 전 줄을 싣는다. */
  readonly include?: boolean;
  /** `include=opening-day`를 보냈다. 첫 쪽에만 머리 개표판 하루를 싣는다(#1143). */
  readonly openingDay?: boolean;
}

const dayOf = (row: MyAuctionLedgerRowWire) =>
  Temporal.Instant.from(row.openedAt).toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString();

/** 서버 개표판 하루를 흉내 낸다 — 이번 달이고 오늘 줄이 있으면 오늘, 아니면 그 달 장부 줄의 마지막 개찰 날이다. */
function openingDayOf(input: {
  readonly month: string;
  readonly opened: readonly MyAuctionLedgerRowWire[];
  readonly ahead: readonly MyAuctionLedgerRowWire[];
}): MyAuctionLedgerV1Response['openingDay'] {
  const hasToday =
    input.month === RESULTS_MONTH &&
    [...input.opened, ...input.ahead].some((row) => dayOf(row) === RESULTS_TODAY);
  const latest = input.opened.map(dayOf).toSorted().at(-1) ?? null;
  const day = hasToday ? RESULTS_TODAY : latest;
  if (day === null) return null;
  const rows = [
    ...input.opened
      .filter((row) => dayOf(row) === day)
      .map((row) => ({ row, state: { kind: 'opened' as const, result: row.result } })),
    ...input.ahead
      .filter((row) => dayOf(row) === day)
      .map((row) => ({ row, state: { kind: 'before-opening' as const } }))
  ]
    .toSorted(
      (left, right) =>
        Temporal.Instant.compare(
          Temporal.Instant.from(left.row.openedAt),
          Temporal.Instant.from(right.row.openedAt)
        ) || Number(BigInt(left.row.auctionId) - BigInt(right.row.auctionId))
    )
    .map(({ row, state }) => ({
      auctionId: row.auctionId,
      businessId: row.businessId,
      openedAt: row.openedAt,
      state
    }));
  return { day, today: day === RESULTS_TODAY, total: rows.length, rows };
}

const isAhead = (row: MyAuctionLedgerRowWire) =>
  Temporal.Instant.compare(
    Temporal.Instant.from(row.openedAt),
    Temporal.Instant.from(RESULTS_NOW)
  ) > 0;

/** fixture 서버의 장부 응답이다. 서버 술어를 흉내 낸 최소한이다 — 사업장·달·결과로 거르고 100줄씩 끊는다. */
export function myLedgerResponse(query: MyLedgerQuery): MyAuctionLedgerV1Response {
  const businesses = query.businessIds.length === 0 ? query.allBusinessIds : query.businessIds;
  const all = myLedgerRows(query.allBusinessIds).filter((row) =>
    businesses.includes(row.businessId)
  );
  const month = query.month ?? RESULTS_MONTH;
  // 서버 장부 창은 지금에서 잘린다. 아직 개찰하지 않은 줄은 장부 줄이 아니라 개찰 전 줄이다.
  const inMonth = all.filter((row) => row.openedMonth === month && !isAhead(row));
  const ahead = all
    .filter((row) => row.openedMonth === month && isAhead(row))
    .toSorted(
      (left, right) =>
        Temporal.Instant.compare(
          Temporal.Instant.from(left.openedAt),
          Temporal.Instant.from(right.openedAt)
        ) || Number(BigInt(left.auctionId) - BigInt(right.auctionId))
    );
  const summary = {
    total: 0,
    won: 0,
    aboveFloor: 0,
    belowFloor: 0,
    failed: 0,
    unknown: 0,
    rosterPending: 0
  };
  for (const row of inMonth) {
    summary.total += 1;
    summary[SUMMARY_KEYS[row.result]] += 1;
  }
  // 서버 장부와 같은 차례다: 개찰 늦은 순, 같으면 공고 id 큰 순.
  const matching = inMonth
    .filter((row) => query.result === null || row.result === query.result)
    .toSorted(
      (left, right) =>
        Temporal.Instant.compare(
          Temporal.Instant.from(right.openedAt),
          Temporal.Instant.from(left.openedAt)
        ) || Number(BigInt(right.auctionId) - BigInt(left.auctionId))
    );
  let rows: readonly MyAuctionLedgerRowWire[];
  let nextCursor: string | null = null;
  if (query.ids.length > 0) rows = matching.filter((row) => query.ids.includes(row.auctionId));
  else {
    const start =
      query.cursor === null ? 0 : matching.findIndex((row) => keyOf(row) === query.cursor) + 1;
    rows = matching.slice(start, start + 100);
    const last = rows.at(-1);
    nextCursor = start + 100 < matching.length && last !== undefined ? keyOf(last) : null;
  }
  const months = Array.from({ length: 12 }, (_unused, index) =>
    Temporal.PlainYearMonth.from(RESULTS_MONTH)
      .subtract({ months: 11 - index })
      .toString()
  ).map((entry) => ({
    month: entry,
    count: all.filter((row) => row.openedMonth === entry && !isAhead(row)).length
  }));
  const outsidePass = month < RESULTS_PASS_FROM;
  return {
    month,
    months,
    pass: { state: outsidePass ? 'outside-pass' : 'inside-pass' },
    businesses: businesses.map((businessId) => ({ businessId, linked: true })),
    summary,
    rows: outsidePass
      ? rows.map((row) => ({ ...row, eatbid: { state: 'none', reason: 'outside-pass' } }))
      : [...rows],
    nextCursor,
    ...(query.include === true && query.cursor === null && query.ids.length === 0
      ? {
          beforeOpening: {
            total: ahead.length,
            rows: ahead.slice(0, 100).map(({ result: _result, ...row }) => ({
              ...row,
              outcome: { state: 'undetermined' as const },
              own: null,
              winner: null
            }))
          }
        }
      : {}),
    ...(query.openingDay === true && query.cursor === null && query.ids.length === 0
      ? { openingDay: openingDayOf({ month, opened: inMonth, ahead }) }
      : {}),
    meta: {
      asOf: RESULTS_NOW,
      calculationVersion: 'auction-ledger-2',
      roundSummaryBuildId: RESULTS_BUILD_ID,
      learnedValueBuild: { buildId: '88', computedAt: kst('2026-11-30', '04:00') }
    }
  };
}

const GIMHAE = {
  codeValueId: '4901',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남 김해시'
};
const YANGSAN = {
  codeValueId: '4903',
  code: '15655',
  scheme: 'eat:eligibility-area',
  label: '경남 양산시'
};

const GWANGJU_ALL = {
  codeValueId: '4801',
  code: '15100',
  scheme: 'eat:eligibility-area',
  label: '광주 전체'
};
const JEONNAM_ALL = {
  codeValueId: '4802',
  code: '15200',
  scheme: 'eat:eligibility-area',
  label: '전남 전체'
};

/** 지난 30일(주말 빼고) 날마다 여덟 공고의 내 지역 낙찰 줄이다. 낙찰 업체 이름은 실명 자리의 합성 이름이다. */
export function myAreaAwardRows(): readonly MyAreaAwardRowWire[] {
  let seq = 0;
  return openDays(30).flatMap((day, dayIndex) =>
    ['09:30', '10:00', '10:00', '10:00', '11:00', '11:00', '13:00', '14:00']
      .filter((time) => day !== RESULTS_TODAY || time < '11:00')
      .map((time, index) => {
        seq += 1;
        return {
          auctionId: String(800_000 + dayIndex * 100 + index),
          openedAt: kst(day, time),
          organization: {
            organizationId: String(600 + (seq % SCHOOLS.length)),
            label: SCHOOLS[(seq + 3) % SCHOOLS.length] ?? '학교'
          },
          displayBidNo: `E2612${String(800_000 + dayIndex * 100 + index).slice(-6)}-0`,
          title: '축산물 구매',
          eligibilityAreas:
            seq % 3 === 0 ? [YANGSAN] : seq % 5 === 0 ? [GIMHAE, YANGSAN] : [GIMHAE],
          winner:
            seq % 11 === 0
              ? null
              : {
                  supplierPartyId: String(4300 + (seq % FIRMS.length)),
                  name: FIRMS[seq % FIRMS.length] ?? '업체'
                },
          participantCount: 30 + (seq % 60),
          awardedRate: pct(`89.${String(300 + (seq % 9) * 41).padStart(3, '0')}0`)
        };
      })
  );
}

export function myAreaAwardsResponse(input: {
  readonly businessIds: readonly string[];
  readonly cursor: string | null;
}): MyAreaAwardsV1Response {
  const only = input.businessIds.length === 1 ? input.businessIds[0] : undefined;
  if (only === RESULTS_LEGACY_AREA_BUSINESS || only === RESULTS_UNSET_AREA_BUSINESS)
    return {
      period: { fromDate: '2026-11-15', throughDate: RESULTS_TODAY },
      businesses: [
        {
          businessId: only,
          areaSource: only === RESULTS_UNSET_AREA_BUSINESS ? 'unset' : 'past-bids'
        }
      ],
      areas:
        only === RESULTS_LEGACY_AREA_BUSINESS
          ? [
              { area: GWANGJU_ALL, inUse: false },
              { area: JEONNAM_ALL, inUse: false }
            ]
          : [],
      total: 0,
      rows: [],
      nextCursor: null,
      meta: {
        asOf: RESULTS_NOW,
        calculationVersion: 'area-awards-1',
        roundSummaryBuildId: RESULTS_BUILD_ID
      }
    };
  const all = myAreaAwardRows();
  const start =
    input.cursor === null ? 0 : all.findIndex((row) => row.auctionId === input.cursor) + 1;
  const rows = all.slice(start, start + 30);
  return {
    period: { fromDate: '2026-11-15', throughDate: RESULTS_TODAY },
    businesses: input.businessIds.map((businessId) => ({ businessId, areaSource: 'past-bids' })),
    areas: [
      { area: GIMHAE, inUse: true },
      { area: YANGSAN, inUse: true }
    ],
    total: all.length,
    rows: [...rows],
    nextCursor: start + 30 < all.length ? (rows.at(-1)?.auctionId ?? null) : null,
    meta: {
      asOf: RESULTS_NOW,
      calculationVersion: 'area-awards-1',
      roundSummaryBuildId: RESULTS_BUILD_ID
    }
  };
}
