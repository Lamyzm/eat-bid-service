/**
 * 홈 전국 현황판 시험의 원천 줄이다. 오늘 올라온 공고, 오늘 나온 결과, 오늘 개찰하는 공고의 지역을 한 벌 정해 두고, 응답의 수(시도·시군구·묶음·업체별)는
 * 모두 이 줄에서 센다. 이름과 금액은 모두 지어낸 것이고 씨앗이 같으면 줄도 같다. 지금은 새 홈 시험과 같은 2026년 12월 23일 11시 24분(KST)이다.
 */
import type { IntakeTodayNoticeRow, IntakeTodayResultRow } from '@eatbid/contracts/api/v1/intake';

import {
  FIXTURE_SIDOS,
  sidoReference,
  sigunguReference
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';

const MINUTE = 60_000;
const NOTICES = 894;
const RESULTS = 340;
/** `live`가 더할 수 있는 결과다. 한 번에 셋씩 붙는다. */
const ARRIVALS = 300;

const FRONT = ['새봄', '가온', '누리', '다솜', '라온', '마루', '바른', '한울', '사랑채', '아라'];
const BACK = ['', '중앙', '동', '서', '남', '북', '제일', '샛별', '푸른', '하늘'];
const KIND = [
  '초등학교',
  '중학교',
  '고등학교',
  '유치원',
  '초등학교병설유치원',
  '소프트웨어마이스터고등학교',
  '어린이집'
];
const ITEMS = [
  '육류',
  '육류',
  '농산물',
  '농산물',
  '가공식품',
  '가공식품',
  '수산물',
  '김치류',
  '육류 , 가금류',
  '농산물 , 수산물 , 육류 , 가공식품',
  '곡류',
  '우유류',
  null
];
/** 앞말과 뒷말을 이어 업체 이름 일흔둘을 만든다. 이름과 번호가 하나씩 짝이 맞아야 순위에 같은 이름이 두 번 나오지 않는다. */
const FIRM_FRONT = [
  '가나',
  '해들',
  '다라',
  '마바',
  '사아',
  '자차',
  '카타',
  '파하',
  '너른',
  '도담',
  '솔잎',
  '돌담'
];
const FIRM_BACK = ['푸드', '유통', '축산', '식품', '미트', '농산'];
/** 공고 제목이다. 품목을 읽지 못한 줄에서만 화면에 나온다. `{학교}`로 시작하는 제목은 화면이 학교 이름을 뺀다. */
const TITLES = [
  '2027년 1월 학교급식 식재료 구매',
  '{학교} 2027년 1월 급식용 식재료 구매 입찰',
  '1월분 급식 물품(공산품) 소액수의 견적제출 안내',
  '{학교} 겨울방학 돌봄교실 중식 식재료',
  '2027학년도 1~2월 급식 식자재 연간단가 구매(긴급)',
  '1월 1차 학교급식 부식 구입 견적 공고'
];
const FIRMS = FIRM_BACK.flatMap((back, order) =>
  FIRM_FRONT.map((front) => `${order % 3 === 0 ? '주식회사 ' : ''}${front}${back}`)
);

function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const instant = (millis: number) => `${new Date(millis).toISOString().slice(0, 19)}Z`;
/** 오늘(2026-12-23) KST 시각이다. */
const today = (hour: number, minute = 0) => Date.UTC(2026, 11, 23, hour - 9, minute);

type Region = IntakeTodayNoticeRow['region'];

/** 수를 몫대로 나눈다. 합이 어긋나지 않게 끝자리가 큰 곳부터 하나씩 더 준다. */
function shared(total: number, weights: readonly number[]): readonly number[] {
  const whole = weights.reduce((sum, weight) => sum + weight, 0);
  const exact = weights.map((weight) => (total * weight) / whole);
  const floors = exact.map(Math.floor);
  const left = total - floors.reduce((sum, count) => sum + count, 0);
  const next = new Set(
    exact
      .map((value, index) => ({ index, rest: value - floors[index]! }))
      .toSorted((one, other) => other.rest - one.rest)
      .slice(0, left)
      .map(({ index }) => index)
  );
  return floors.map((count, index) => count + (next.has(index) ? 1 : 0));
}

/** 오늘 개찰하는 공고마다 하나씩인 지역이다. */
const OPENING_REGIONS: readonly Region[] = FIXTURE_SIDOS.flatMap((sido) => {
  const counts = shared(
    sido.openings,
    sido.sigungus.map(([, , weight]) => weight)
  );
  return sido.sigungus.flatMap((sigungu, index) =>
    Array.from({ length: counts[index]! }, () => ({
      sido: sidoReference(sido),
      sigungu: sigunguReference(sigungu)
    }))
  );
});

function shuffled<Value>(values: readonly Value[], random: () => number): readonly Value[] {
  const mixed = [...values];
  for (let last = mixed.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other]!, mixed[last]!];
  }
  return mixed;
}

/** 결과의 지역은 오늘 개찰 가운데서 겹치지 않게 고른다. 그래야 어느 지역도 결과가 개찰보다 많지 않다. */
const RESULT_REGIONS = shuffled(OPENING_REGIONS, randomFrom(1244));

function maker(seed: number) {
  const random = randomFrom(seed);
  const pick = <Value>(values: readonly Value[]) => values[Math.floor(random() * values.length)]!;
  const row = (id: number, arrivedAt: number, region: Region) => {
    const school = `${pick(FRONT)}${pick(BACK)}${pick(KIND)}`;
    return {
      auctionAttemptId: String(id),
      runId: null,
      runRowCount: 0,
      arrivedAt: instant(arrivedAt),
      organization: { organizationId: String(50_000 + id), label: school },
      title: pick(TITLES).replace('{학교}', school),
      displayBidNo: `20261223${String(id).slice(-4)}-00`,
      region,
      itemLabel: pick(ITEMS),
      baseAmount: { amount: `${Math.round(900 + random() * 24_000) * 1_000}.00`, currency: 'KRW' },
      floorRate: { value: '87.745', unit: 'percentage-points' }
    };
  };
  return { random, pick, row };
}

/** 품목 라벨은 갈래와 상관없이 늘 싣는다. */
type Sourced<Row extends IntakeTodayNoticeRow | IntakeTodayResultRow> = Row & {
  readonly itemLabel: string | null;
};
export type NoticeSource = Sourced<IntakeTodayNoticeRow>;
export type ResultSource = Sourced<IntakeTodayResultRow>;

/** 새 공고는 8시 40분부터 11시 20분까지 10분마다 함께 들어온다. 개찰이 많은 지역에서 공고도 많이 나온다. */
const NOTICE_WAVES = 17;

function noticeSource(): readonly NoticeSource[] {
  const { random, pick, row } = maker(1182);
  return Array.from({ length: NOTICES }, (_, index) => {
    const opensAt = Date.UTC(2026, 11, pick([28, 29, 30, 30, 31]), pick([0, 1, 1, 2, 5]));
    const arrivedAt = today(8, 40) + Math.floor(random() * NOTICE_WAVES) * 10 * MINUTE;
    return {
      ...row(880_000 + index, arrivedAt, pick(OPENING_REGIONS)),
      closesAt: instant(opensAt - 60 * MINUTE),
      opensAt: instant(opensAt)
    } as NoticeSource;
  }).toSorted(latestFirst);
}

/** 개찰하고 20~30분 뒤에 결과가 함께 들어온다. 11시 개찰은 지금까지 11시 20분 것만 나왔다. 유찰이 섞여 낙찰 업체와 낙찰률이 없는 줄도 있다. */
function resultSource(
  seed: number,
  count: number,
  from: number,
  regions: readonly Region[]
): readonly ResultSource[] {
  const { random, pick, row } = maker(seed);
  return Array.from({ length: count }, (_, index) => {
    const openedAt = pick([today(9), today(10), today(10), today(10), today(11)]);
    const wait = openedAt === today(11) ? 20 : pick([20, 25, 30]);
    const failed = random() < 0.03;
    // 앞쪽 업체가 더 자주 낙찰받아야 순위가 선다.
    const firm = Math.floor(random() ** 1.5 * FIRMS.length);
    return {
      ...row(from + index, openedAt + wait * MINUTE, regions[index]!),
      openedAt: instant(openedAt),
      winner: failed
        ? null
        : {
            supplierPartyId: String(9_500 + firm),
            label: FIRMS[firm]!
          },
      awardedBidRate: failed
        ? null
        : { value: (88 + random() * 6).toFixed(4), unit: 'percentage-points' },
      listCount: failed ? 1 : Math.ceil(random() ** 2 * 180) + 1
    } as ResultSource;
  });
}

function latestFirst(
  left: { readonly arrivedAt: string; readonly auctionAttemptId: string },
  right: { readonly arrivedAt: string; readonly auctionAttemptId: string }
): number {
  return (
    right.arrivedAt.localeCompare(left.arrivedAt) ||
    Number(right.auctionAttemptId) - Number(left.auctionAttemptId)
  );
}

export const NOTICE_SOURCE = noticeSource();
/** 어제 저녁에 개찰해 오늘 아침 첫 수집에 결과가 들어온 공고 수다. 결과 수에는 들고 오늘 개찰 수에는 들지 않는다. */
const OPENED_YESTERDAY = 6;
export const RESULT_SOURCE = resultSource(1244, RESULTS, 870_000, RESULT_REGIONS)
  .map((row, index) =>
    index < OPENED_YESTERDAY
      ? { ...row, openedAt: instant(today(17 - 24)), arrivedAt: instant(today(8, 35)) }
      : row
  )
  .toSorted(latestFirst);

/** `live`에서 뒤늦게 붙는 결과다. 셋씩 함께 들어오고 받은 시각이 모두 지금 줄보다 늦다. */
export const ARRIVING_RESULTS = resultSource(
  77,
  ARRIVALS,
  875_000,
  RESULT_REGIONS.slice(RESULTS)
).map((row, index) => ({
  ...row,
  openedAt: instant(today(11)),
  arrivedAt: instant(today(11, 25) + Math.floor(index / 3) * MINUTE)
}));

/** 오늘 개찰하는 공고의 지역이다. `unplaced`가 더할 지역 모르는 공고는 여기 없다. */
export const OPENING_SOURCE = OPENING_REGIONS;

/** `unplaced`에서 지역을 읽지 못한 줄이다. 50건에 하나는 시도부터, 다른 하나는 시군구만 모른다. */
export function withUnreadRegions<Row extends { readonly region: Region }>(
  rows: readonly Row[]
): readonly Row[] {
  return rows.map((row, index) => {
    if (index % 50 === 10) return { ...row, region: { sido: null, sigungu: null } };
    return index % 50 === 30 ? { ...row, region: { ...row.region, sigungu: null } } : row;
  });
}

const oneDayEarlier = (at: string) => instant(Date.parse(at) - 24 * 60 * MINUTE);

/** 어제 들어온 줄이다. 오늘 줄과 같은 공고를 하루 앞당겨 쓴다. 마감과 개찰 예정은 그대로 다음 주다. */
export const YESTERDAY_NOTICES: readonly NoticeSource[] = NOTICE_SOURCE.map((row) => ({
  ...row,
  arrivedAt: oneDayEarlier(row.arrivedAt)
}));
export const YESTERDAY_RESULTS: readonly ResultSource[] = RESULT_SOURCE.map((row) => ({
  ...row,
  arrivedAt: oneDayEarlier(row.arrivedAt),
  openedAt: row.openedAt && oneDayEarlier(row.openedAt)
}));

/** `지금까지 들어온 줄만` 남긴다. 멈춘 수집은 그 시각 뒤의 줄을 아직 모른다. */
export function arrivedBy<Row extends { readonly arrivedAt: string }>(
  rows: readonly Row[],
  through: string
): readonly Row[] {
  return rows.filter(({ arrivedAt }) => arrivedAt <= through);
}
