/**
 * 넣을 공고 시험의 원천 공고다. 학교 이름·번호·금액은 모두 지어낸 것이고 씨앗이 같으면 줄도 같다. 마감은 시험을 돌리는 날(KST)에서 센다. 화면은 지금 마감 전인
 * 공고만 읽으므로 날짜를 못 박으면 며칠 뒤 빈 목록이 된다.
 *
 * 목록은 시각이 아니라 날짜로만 정해진다. 화면에 답하는 시험 서버와 수를 다시 세는 시험은 다른 프로세스라, 시각에 따라 공고가 빠지면 마감 시각을 사이에 두고 두 수가
 * 어긋난다(#1429).
 */
import { Temporal } from '@eatbid/domain';
import type { OpenAuction } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { HOUR, instantSecondsIso, kstDateOf } from '../open-auction-rows';
import { WORK_SIDOS, workArea } from './areas';

export interface WorkNotice {
  readonly wire: OpenAuction & { readonly opensAt: string | null; readonly externalBidId: string };
  readonly items: readonly AuctionItemAtom[];
  readonly closesOn: string;
  readonly closesHour: number;
  readonly announcedOn: string;
}

const DAY = 24 * HOUR;
/** 최근 넣은 지역과 품목으로 거른 처음 목록이 한 쪽(100건) 안에 드는 크기다. 단위 시험이 지킨다. */
const COUNT = 1_100;
/** 날마다의 몫이다. 뒤 두 칸은 드물게 먼 마감이다. */
const DAY_WEIGHTS = [30, 26, 5, 3, 16, 9, 6, 3, 0, 1, 1] as const;
const CLOSING_HOURS = [10, 10, 10, 11, 11, 12, 13, 14, 14, 15, 16, 16, 17, 23] as const;
const FRONT = [
  '가온',
  '누리',
  '다솜',
  '라온',
  '마루',
  '바른',
  '새봄',
  '아라',
  '자람',
  '차오름',
  '큰솔',
  '타래',
  '푸른내',
  '하늘빛',
  '햇살',
  '여울',
  '윤슬',
  '미리내',
  '한별',
  '도담'
] as const;
const BACK = ['', '동', '서', '남', '북', '중앙', '제일'] as const;
const KINDS = [
  '초등학교',
  '초등학교',
  '초등학교',
  '중학교',
  '중학교',
  '고등학교',
  '유치원',
  '초등학교병설유치원'
] as const;
const LABELS: readonly (readonly AuctionItemAtom[])[] = [
  ['육류', '가금류'],
  ['육류'],
  ['가공식품'],
  ['농산물'],
  ['수산물'],
  ['김치류'],
  ['가금류'],
  ['우유류'],
  ['곡류'],
  ['농산물', '수산물', '육류', '가공식품']
];

function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function weighted<T>(
  entries: readonly T[],
  weightOf: (entry: T) => number,
  random: () => number
): T {
  let left = random() * entries.reduce((sum, entry) => sum + weightOf(entry), 0);
  return entries.find((entry) => (left -= weightOf(entry)) < 0) ?? entries.at(-1)!;
}

/** 공고의 마감과 올라온 때는 수백 가지뿐이라 같은 때를 거듭 옮기지 않는다. 달력 셈이 이 자료를 만드는 시간의 대부분이다. */
function calendar() {
  const seen = new Map<number, { readonly iso: string; readonly date: string }>();
  return (milliseconds: number) => {
    const known = seen.get(milliseconds);
    if (known !== undefined) return known;
    const iso = instantSecondsIso(milliseconds);
    const at = { iso, date: kstDateOf(iso) };
    seen.set(milliseconds, at);
    return at;
  };
}

const changeKind = (code: string, label: string) => ({
  codeValueId: `66${code}`,
  code,
  scheme: 'eat:announcement-change-kind',
  label
});

function noticeOf(
  index: number,
  { midnight, observedAt }: { readonly midnight: number; readonly observedAt: string },
  random: () => number,
  at: ReturnType<typeof calendar>
): WorkNotice {
  const one = <T>(entries: readonly T[]) => entries[Math.floor(random() * entries.length)]!;
  // 경남을 넉넉히 섞는다. 이 계정들이 최근 넣은 지역이다.
  const sido = weighted(
    WORK_SIDOS,
    ({ name, weight }) => (name === '경남' ? weight * 2.2 : weight),
    random
  );
  const home = weighted(sido.sigungus, ({ weight }) => weight, random).area;
  const spread = random();
  const areas =
    spread < 0.3
      ? [sido.whole]
      : spread < 0.36
        ? [home, sido.sigungus[0]!.area].filter((area, at, all) => all.indexOf(area) === at)
        : spread < 0.38
          ? null
          : [home];
  const day = weighted([...DAY_WEIGHTS.keys()], (days) => DAY_WEIGHTS[days]!, random);
  const drawnHour = one(CLOSING_HOURS);
  const drawnMinute = drawnHour === 23 ? 59 : one([0, 0, 0, 30]);
  // 오늘 마감은 모두 하루의 끝이다. 낮에 마감하는 공고를 두면 시험이 도는 동안 마감이 지난다.
  const [hour, minute] = day === 0 ? [23, 59] : [drawnHour, drawnMinute];
  const closes = midnight + day * DAY + hour * HOUR + minute * 60_000;
  const items = random() < 0.05 ? [] : one(LABELS);
  const kind = random();
  const floor = random();
  const school = `${one(FRONT)}${one(BACK)}${one(KINDS)}`;
  const announced = midnight - (random() < 0.12 ? 0 : 1 + Math.floor(random() * 4)) * DAY;
  const base = Math.round(1_200 + random() ** 2 * 46_000) * 1_000 + one([0, 0, 500, 340]);
  return {
    items,
    closesOn: at(closes).date,
    closesHour: hour,
    announcedOn: at(announced).date,
    wire: {
      auctionAttemptId: String(7_100_001 + index),
      externalBidId: String(900_000_100_001 + index),
      title: `2027년 1월 학교급식 식재료(${items[0] ?? '축산물'}) 구매 소액수의 견적 제출`,
      organization: {
        organizationId: String(41_001 + (index % 700)),
        label: school,
        type: 'school'
      },
      itemLabel: items.length === 0 ? null : items.join(' , '),
      displayBidNo: `2026-${String(300_001 + index)}`,
      soloBidMethod: null,
      changeKind:
        kind < 0.06
          ? changeKind('003', '재입찰')
          : kind < 0.1
            ? changeKind('001', '변경공고')
            : changeKind('002', '일반공고'),
      floorRate:
        floor < 0.02
          ? null
          : { value: floor < 0.2 ? '88.000' : '90.000', unit: 'percentage-points' },
      region: null,
      eligibilityAreas: areas,
      termsRevisionId: String(8_100_001 + index),
      closesAt: at(closes).iso,
      baseAmount: { amount: `${base}.00`, currency: 'KRW' },
      bidCount: Math.floor(random() * 40),
      observedAt,
      sourceLastChangedAt: null,
      orgSummary: null,
      opensAt: random() < 0.03 ? null : at(closes + HOUR).iso
    }
  };
}

/** 자리마다 다른 꼴을 한 번씩은 담는다. 긴 이름, 이름과 지역을 모르는 공고, 여러 시도에 열린 공고다. */
function edgesOf(rows: readonly WorkNotice[]): readonly WorkNotice[] {
  const gimhae = workArea('경남/김해시');
  const patches: Readonly<Record<number, Partial<OpenAuction>>> = {
    0: {
      organization: {
        organizationId: '41001',
        label: '한울가람과학기술고등학교부설방송통신고등학교',
        type: 'school'
      },
      eligibilityAreas: [gimhae]
    },
    1: { organization: null, eligibilityAreas: [gimhae] },
    2: { eligibilityAreas: [gimhae, workArea('부산/전체'), workArea('경남/양산시')] },
    3: { baseAmount: null, eligibilityAreas: [gimhae] }
  };
  return rows.map((row, index) => ({ ...row, wire: { ...row.wire, ...patches[index] } }));
}

/** 이 시각이 속한 날(KST)에서 며칠 뒤가 시작하는 때다. */
const dayStart = (now: number, days: number) =>
  Temporal.PlainDate.from(kstDateOf(instantSecondsIso(now)))
    .add({ days })
    .toZonedDateTime('Asia/Seoul').epochMilliseconds;

/** 목록이 다음 날 것으로 바뀔 때까지 남은 밀리초다. */
export const untilNextDay = (now: number): number => dayStart(now, 1) - now;

/** 오늘 열려 있는 공고를 마감이 빠른 순으로 돌려준다. 같은 날에는 언제 불러도 같은 목록이고, 수집한 때만 부른 시각을 따른다. */
export function openWorkNotices(now = Date.now()): readonly WorkNotice[] {
  const midnight = dayStart(now, 0);
  const observedAt = instantSecondsIso(now - 6 * 60_000);
  const random = randomFrom(1_249);
  const at = calendar();
  const rows = Array.from({ length: COUNT }, (_, index) =>
    noticeOf(index, { midnight, observedAt }, random, at)
  );
  return edgesOf(rows).toSorted(
    (left, right) =>
      Date.parse(left.wire.closesAt!) - Date.parse(right.wire.closesAt!) ||
      Number(left.wire.auctionAttemptId) - Number(right.wire.auctionAttemptId)
  );
}
