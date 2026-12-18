// 결과 화면(R2 #925) 표시 시험과 브라우저 fixture 서버가 함께 쓰는 합성 장부·내 지역 다른 공고 표본이다. 숫자·학교·업체 이름은 합성
// 값이며 실측이 아니다. "지금"은 넣을 공고 표본과 같은 날(2026-12-14 월) 11:20이다 — 오늘 띠에 결과·명단 대기·개찰 전이 함께 선다.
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
/** 계정 이용권이 시작한 달이다. 그 앞 달 장부는 이용권 밖이라 그때 보인 eatbid 값이 `이용권 없음`이다. */
export const RESULTS_PASS_FROM = '2026-12';

const kstMonthOf = (instant: string) =>
  Temporal.Instant.from(instant)
    .toZonedDateTimeISO('Asia/Seoul')
    .toPlainDate()
    .toPlainYearMonth()
    .toString();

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

/** 낙찰 업체 자리의 이름이다. eaT 공개 명단에 실제로 나오는 꼴(법인 앞머리·괄호 포함)로 두어 칸이 실제 길이로 잘리는지 본다. */
const FIRMS = [
  '너울푸드',
  '주식회사 젠프',
  '우리 푸드원',
  '에프앤에프식품(주)',
  '푸드라인 주식회사',
  '청아푸드',
  '어업회사법인주식회사해광',
  '네잎클로버',
  '일구축산',
  '우진유통'
] as const;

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

/**
 * 같은 공고에 함께 넣은 사업장의 결과다. 유찰·결과 모름은 회차 결과라 모두 같고, 낙찰은 한 사업장만이라 나머지는 하한 위다 — 한 공고를 두
 * 사업장이 함께 딸 수 없다.
 */
function resultFor(
  primary: Exclude<MyAuctionLedgerResult, 'roster-pending'>,
  order: number
): MyAuctionLedgerResult {
  if (order === 0 || primary === 'failed' || primary === 'unknown') return primary;
  return primary === 'below-floor' && order % 2 === 1 ? 'below-floor' : 'above-floor';
}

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
  readonly receiving: boolean;
  readonly winnerName: string;
}): MyAuctionLedgerRowWire {
  const { result, seq } = input;
  const winning = `89.${String(400 + (seq % 7) * 37).padStart(3, '0')}0`;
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
    openedMonth: kstMonthOf(input.openedAt),
    organization: { organizationId: String(500 + (seq % SCHOOLS.length)), label: input.school },
    displayBidNo: `E2612${String(input.auctionId).slice(-6)}-0`,
    title: '축산물 구매',
    baseAmount: won('12000000.00'),
    floorRate: pct('90.000'),
    // 명단을 받기 전에는 예정가격도 명단 줄도 없어 하한과 참여 수를 모른다.
    floor: result === 'roster-pending' ? null : value('89.1000'),
    bidderCount: result === 'roster-pending' ? 0 : 40 + (seq % 50),
    outcome,
    own:
      result === 'roster-pending'
        ? null
        : { value: value(ownRate), belowFloor: result === 'below-floor', won: result === 'won' },
    eatbid:
      input.receiving && kstMonthOf(input.openedAt) >= RESULTS_PASS_FROM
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
 * 아홉에 하나는 사업장 여섯이 함께 넣어 `+N곳 더` 접힘을 본다. 값은 앞 세 사업장만 받는다. 오늘 11:00 공고는 명단 대기이고, 아직
 * 개찰하지 않은 13:00·14:00 공고는 서버 장부처럼 싣지 않는다(창이 지금에서 잘린다).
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
      const opened =
        Temporal.Instant.compare(
          Temporal.Instant.from(openedAt),
          Temporal.Instant.from(RESULTS_NOW)
        ) <= 0;
      const spread =
        businessIds.length >= 6 && seq % 9 === 4
          ? 6
          : businessIds.length > 1 && seq % 4 === 0
            ? 2
            : 1;
      const takers = Array.from(
        { length: spread },
        (_unused, step) => (seq + step) % businessIds.length
      );
      if (!opened) {
        seq += 1;
        continue;
      }
      for (const [order, taker] of takers.entries()) {
        const businessId = businessIds[taker] ?? '';
        rows.push(
          ledgerRow({
            auctionId,
            businessId,
            openedAt,
            school: SCHOOLS[seq % SCHOOLS.length] ?? '학교',
            // 같은 공고의 둘째 사업장은 낙찰이 아니다 — 한 공고를 두 사업장이 함께 딸 수 없다.
            result: pending
              ? 'roster-pending'
              : resultFor(CYCLE[seq % CYCLE.length] ?? 'unknown', order),
            seq: seq + order,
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
  readonly q?: string | null;
  readonly cursor: string | null;
  readonly ids: readonly string[];
}

/** 서버 찾기 술어(학교 이름·공고번호에 그 글이 있음)를 흉내 낸다. */
function matches(
  q: string | null | undefined,
  school: string | null,
  bidNo: string | null
): boolean {
  if (q === null || q === undefined || q === '') return true;
  return (school ?? '').includes(q) || (bidNo ?? '').includes(q);
}

/** fixture 서버의 장부 응답이다. 서버 술어를 흉내 낸 최소한이다 — 사업장·달·결과로 거르고 100줄씩 끊는다. */
export function myLedgerResponse(query: MyLedgerQuery): MyAuctionLedgerV1Response {
  const businesses = query.businessIds.length === 0 ? query.allBusinessIds : query.businessIds;
  const all = myLedgerRows(query.allBusinessIds).filter((row) =>
    businesses.includes(row.businessId)
  );
  const month = query.month ?? RESULTS_MONTH;
  const inMonth = all.filter(
    (row) => row.openedMonth === month && matches(query.q, row.organization.label, row.displayBidNo)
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
    count: all.filter((row) => row.openedMonth === entry).length
  }));
  return {
    month,
    months,
    pass: { state: month >= RESULTS_PASS_FROM ? 'inside-pass' : 'outside-pass' },
    businesses: businesses.map((businessId) => ({ businessId, linked: true })),
    summary,
    rows: [...rows],
    nextCursor,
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
  code: '15500',
  scheme: 'eat:eligibility-area',
  label: '광주 전체'
};
const JEONNAM_ALL = {
  codeValueId: '4802',
  code: '15600',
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
  readonly q?: string | null;
  readonly cursor: string | null;
}): MyAreaAwardsV1Response {
  // 109는 지금 eaT가 쓰지 않는 옛 시도 코드(광주 전체·전남 전체)만 가진 사업장, 110은 넣을 지역을 아직 모르는 사업장이다.
  const only = input.businessIds.length === 1 ? input.businessIds[0] : undefined;
  if (only === '109' || only === '110') {
    return {
      period: { fromDate: '2026-11-15', throughDate: RESULTS_TODAY },
      businesses: [{ businessId: only, areaSource: only === '109' ? 'past-bids' : 'unset' }],
      areas:
        only === '109'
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
  }
  const all = myAreaAwardRows().filter((row) =>
    matches(input.q, row.organization.label, row.displayBidNo)
  );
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
