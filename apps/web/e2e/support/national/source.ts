/**
 * 홈 전국 칸 시험의 원천 줄이다. 오늘 올라온 공고와 오늘 나온 결과를 한 벌 정해 두고, 응답의 수(시도별·품목별·업체별)는 모두 이 줄에서 센다. 이름과
 * 금액은 모두 지어낸 것이고 씨앗이 같으면 줄도 같다. 지금은 새 홈 시험과 같은 2026년 12월 23일 11시 24분(KST)이다.
 */
import type { IntakeTodayNoticeRow, IntakeTodayResultRow } from '@eatbid/contracts/api/v1/intake';

import { NATIONAL_SIDOS } from '../../../src/app/(workspace)/home/__fixtures__/national';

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

function maker(seed: number) {
  const random = randomFrom(seed);
  const pick = <Value>(values: readonly Value[]) => values[Math.floor(random() * values.length)]!;
  /** 개찰이 많은 시도에서 공고와 결과도 많이 나온다. */
  const sido = () => {
    let left = random() * NATIONAL_SIDOS.reduce((sum, { count }) => sum + count, 0);
    return (NATIONAL_SIDOS.find(({ count }) => (left -= count) < 0) ?? NATIONAL_SIDOS[0]!).sido;
  };
  const row = (id: number, arrivedAt: number) => ({
    auctionAttemptId: String(id),
    runId: null,
    runRowCount: 0,
    arrivedAt: instant(arrivedAt),
    organization: {
      organizationId: String(50_000 + id),
      label: `${pick(FRONT)}${pick(BACK)}${pick(KIND)}`
    },
    title: '2027년 1월 학교급식 식재료 구매',
    displayBidNo: `20261223${String(id).slice(-4)}-00`,
    region: { sido: sido(), sigungu: null },
    baseAmount: { amount: `${Math.round(900 + random() * 24_000) * 1_000}.00`, currency: 'KRW' },
    floorRate: { value: '87.745', unit: 'percentage-points' }
  });
  return { random, pick, row };
}

function noticeSource(): readonly IntakeTodayNoticeRow[] {
  const { random, pick, row } = maker(1182);
  return Array.from({ length: NOTICES }, (_, index) => {
    const opensAt = Date.UTC(2026, 11, pick([28, 29, 30, 30, 31]), pick([0, 1, 1, 2, 5]));
    return {
      ...row(880_000 + index, today(8, 40) + Math.floor(random() * 160) * MINUTE),
      itemLabel: pick(ITEMS),
      closesAt: instant(opensAt - 60 * MINUTE),
      opensAt: instant(opensAt)
    } as IntakeTodayNoticeRow;
  }).toSorted(latestFirst);
}

/** 개찰하고 21~24분 뒤에 결과가 들어온다. 유찰이 섞여 낙찰 업체와 낙찰률이 없는 줄도 있다. */
function resultSource(seed: number, count: number, from: number): readonly IntakeTodayResultRow[] {
  const { random, pick, row } = maker(seed);
  return Array.from({ length: count }, (_, index) => {
    const openedAt = pick([today(9), today(10), today(10), today(10), today(11)]);
    const failed = random() < 0.03;
    // 앞쪽 업체가 더 자주 낙찰받아야 순위가 선다.
    const firm = Math.floor(random() ** 1.5 * FIRMS.length);
    return {
      ...row(from + index, openedAt + Math.floor(21 + random() * 4) * MINUTE),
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
    } as IntakeTodayResultRow;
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
export const RESULT_SOURCE = resultSource(1244, RESULTS, 870_000)
  .map((row, index) =>
    index < OPENED_YESTERDAY
      ? { ...row, openedAt: instant(today(17 - 24)), arrivedAt: instant(today(8, 35)) }
      : row
  )
  .toSorted(latestFirst);

/** `live`에서 뒤늦게 붙는 결과다. 받은 시각이 모두 지금 줄보다 늦다. */
export const ARRIVING_RESULTS = resultSource(77, ARRIVALS, 875_000).map((row, index) => ({
  ...row,
  arrivedAt: instant(today(11, 25) + Math.floor(index / 3) * 1_000)
}));

/** `지금까지 들어온 줄만` 남긴다. 멈춘 수집은 그 시각 뒤의 줄을 아직 모른다. */
export function arrivedBy<Row extends { readonly arrivedAt: string }>(
  rows: readonly Row[],
  through: string
): readonly Row[] {
  return rows.filter(({ arrivedAt }) => arrivedAt <= through);
}
