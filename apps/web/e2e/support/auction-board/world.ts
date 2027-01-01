/**
 * @module 책임: 공고 상세(#1181·#1183) 브라우저 시험이 쓰는 지어낸 학교 하나의 일곱 해치 회차와 명단을 만든다. 같은 씨앗이라 실행마다 같은 값이고, 날짜만 오늘을
 * 따라 움직인다. 학교·업체 이름과 번호는 모두 지어낸 것이다.
 */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

export const BOARD_ORGANIZATION_ID = '43';
export const BOARD_SCHOOL = '가온중학교';
/** 어제 개찰해 명단이 나온 공고다. 사업장 여럿이 넣었다. */
export const OPENED_ID = '9301';
/** 18분 뒤 개찰할 공고다. */
export const BEFORE_ID = '9302';
/** 18분 뒤 개찰할 하한율 88% 공고다. eatbid 값을 내지 않는다. */
export const BEFORE_LOW_FLOOR_ID = '9310';
/** 8분 전에 개찰했고 명단을 기다린다. */
export const WAITING_ID = '9303';
/** 어제 유찰됐고 재공고가 있다. */
export const FAILED_ID = '9304';
/** 어제 개찰한 하한율 88% 공고다. */
export const LOW_FLOOR_ID = '9305';
/** 한 업체만 넣은 공고다. */
export const SINGLE_ID = '9306';
/** 같은 날 이 학교의 다른 공고다. */
export const SAME_DAY_ID = '9307';

/** 어제 개찰했고 내 사업장이 한 곳도 넣지 않은 공고와 그 학교다. 이 학교의 지난 회차에는 9301 대신 이 공고가 있다. */
export const NOT_ENTERED_ID = '9313';
export const NOT_ENTERED_ORGANIZATION_ID = '46';

/** 어제 유찰됐고 내 사업장이 한 곳도 넣지 않은 공고다. 학교의 지난 회차에는 없다. */
export const FAILED_NOT_ENTERED_ID = '9314';

/** 한 해 앞에 개찰해 유찰된 육류 공고다. 앞뒤로 같은 품목의 낙찰이 이어지지만 이 공고는 그 가운데 없다. */
export const FAILED_LONG_AGO_ID = '9315';
/** 한 해 앞에 개찰한 육류 공고다. 유찰된 공고가 이 날짜를 쓴다. */
export const LONG_AGO_ID = '9412';

/** 학교, 지역, 명단 자료를 모두 못 읽는 공고와 그 학교다. */
export const BROKEN_ID = '9308';
export const BROKEN_ORGANIZATION_ID = '44';
/** 학교와 지역 자료가 늦게 오는 공고와 그 학교다. */
export const LATE_ID = '9309';
export const LATE_ORGANIZATION_ID = '45';

/** 명단 대기 공고(9303)의 명단을 들인다. 계약 경로가 아니라 시험이 부르는 제어 경로다. */
export const BOARD_ROSTER_ARRIVE_PATH = '/__auction-board-arrive';
export const BOARD_RESET_PATH = '/__auction-board-reset';

export function organizationOf(auctionId: string): string {
  switch (auctionId) {
    case BROKEN_ID:
      return BROKEN_ORGANIZATION_ID;
    case LATE_ID:
      return LATE_ORGANIZATION_ID;
    case NOT_ENTERED_ID:
      return NOT_ENTERED_ORGANIZATION_ID;
    default:
      return BOARD_ORGANIZATION_ID;
  }
}

export interface Bid {
  readonly party: string;
  readonly rate: number;
}

export interface Round {
  readonly id: string;
  readonly openedAt: string;
  readonly items: readonly AuctionItemAtom[];
  readonly floorRate: '90.000' | '88.000';
  readonly base: number;
  readonly floor: number;
  /** 하한 이상 가장 낮은 값부터 늘어선 명단이다. 하한미달은 뒤에 선다. */
  readonly bids: readonly Bid[];
}

const DAY = 86_400_000;
const KST = 9 * 3_600_000;
const FIRMS = [
  '늘봄미트',
  '청아름축산',
  '한들식품',
  '두레푸드',
  '산들바람유통',
  '큰나무식자재',
  '온새미로푸드',
  '바른고기마을',
  '초록들판',
  '새벽시장축산',
  '햇살담은식품',
  '모아미트',
  '다온푸드',
  '금빛축산',
  '정든유통',
  '우리들식자재',
  '하늘목장',
  '미소푸드',
  '한결축산',
  '봄내식품',
  '동그라미유통',
  '참좋은미트',
  '솔바람푸드',
  '아침들식품',
  '나래축산',
  '들샘유통',
  '은하수식품',
  '마루미트',
  '진솔푸드',
  '너른들축산',
  '새마루식품',
  '고운미트',
  '한빛들유통',
  '꽃다지푸드',
  '물결축산',
  '도담식품',
  '해솔미트',
  '별빛유통',
  '가비축산',
  '라온식자재'
] as const;
/** 홈 시험 계정의 사업장 업체다(`home/account.ts`). 상세의 `사업장`과 명단 줄이 이 번호로 이어진다. */
export const HOUSEHOLD = Array.from({ length: 14 }, (_unused, index) => String(8_301 + index));
const HOUSEHOLD_NAMES = [
  '해오름푸드',
  '주식회사 들꽃축산',
  '농업회사법인 맑은샘식품 주식회사',
  '온누리미트',
  '(주)다정유통',
  '한아름수산',
  '별마루농산',
  '가람식자재',
  '예그린푸드시스템',
  '소담축산',
  '푸른언덕농산',
  '달구름식품',
  '나무그늘유통',
  '여울목수산'
] as const;

export const isHousehold = (party: string) => HOUSEHOLD.indexOf(party) >= 0;

export function firmName(party: string): string {
  const own = HOUSEHOLD.indexOf(party);
  return own >= 0 ? HOUSEHOLD_NAMES[own]! : (FIRMS[Number(party) - 7_001] ?? '이름 없는 업체');
}

/** 같은 씨앗이면 같은 수가 나오는 작은 난수다. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const fixed = (value: number) => Number(value.toFixed(4));

/** 오늘(KST)에서 `days`일 뒤 `hour`시 `minute`분의 UTC 시각이다. */
export function kstAt(days: number, hour = 11, minute = 0): string {
  const day = new Date(Date.now() + KST + days * DAY).toISOString().slice(0, 10);
  const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return new Date(`${day}T${clock}:00+09:00`).toISOString().replace('.000Z', 'Z');
}

/** 지금에서 `minutes`분 뒤(음수면 앞)의 분 단위 시각이다. */
export function minutesFromNow(minutes: number): string {
  return new Date(Math.floor(Date.now() / 60_000 + minutes) * 60_000)
    .toISOString()
    .replace('.000Z', 'Z');
}

function rosterOf(seed: number, floor: number, count: number, own: number): readonly Bid[] {
  const next = random(seed);
  const pool = [...FIRMS.keys()].map((index) => ({ index, key: next() ** (1 + (index % 5) / 2) }));
  const firms = pool.toSorted((a, b) => b.key - a.key).slice(0, count - own);
  const bids = [
    ...firms.map(({ index }) => ({
      party: String(7_001 + index),
      rate: fixed(
        next() < 0.1 ? floor - next() * 0.5 : floor + 0.1 - Math.log(1 - next() * 0.97) * 0.75
      )
    })),
    ...HOUSEHOLD.slice(0, own).map((party, index) => ({
      party,
      rate: fixed(floor + (index === 7 ? -0.12 : 0.28 + next() * 1.1))
    }))
  ];
  return ordered(bids, floor);
}

function ordered(bids: readonly Bid[], floor: number): readonly Bid[] {
  return bids.toSorted(
    (a, b) => Number(a.rate < floor) - Number(b.rate < floor) || a.rate - b.rate
  );
}

function round(input: {
  readonly id: string;
  readonly seed: number;
  readonly openedAt: string;
  readonly items: readonly AuctionItemAtom[];
  readonly floorRate?: Round['floorRate'];
  readonly count?: number;
  readonly own?: number;
}): Round {
  const next = random(input.seed * 7_919);
  const floorRate = input.floorRate ?? '90.000';
  const floor = fixed(Number(floorRate) * (0.978 + next() * 0.021));
  const count = input.count ?? 14 + Math.floor(next() * 32);
  // 열째 사업장은 어디에도 넣지 않는다. 넣은 기록이 없는 사업장의 화면을 이 사업장으로 본다.
  const own = input.own ?? (next() < 0.86 ? Math.floor(next() * 9) + 1 : 0);
  return {
    id: input.id,
    openedAt: input.openedAt,
    items: input.items,
    floorRate,
    base: 3_000_000 + Math.floor(next() * 1_600) * 5_330,
    floor,
    bids: rosterOf(input.seed, floor, Math.max(count, own), Math.min(own, count))
  };
}

/** 낙찰과 내 사업장 둘의 자리를 손으로 정한 공고다. 접힌 돋보기가 낙찰·내 값·eatbid 값을 한눈에 담는 표본이다. */
function openedRound(): Round {
  const base = round({
    id: OPENED_ID,
    seed: 101,
    openedAt: kstAt(-1),
    items: ['육류'],
    count: 27,
    own: 0
  });
  const floor = 88.0244;
  const others = base.bids.slice(4).map((bid, index) => ({
    party: bid.party,
    rate: fixed(
      index < 3 ? floor - 0.09 * (index + 1) : floor + 0.7 + index * 0.11 + (index % 3) * 0.03
    )
  }));
  return {
    ...base,
    floor,
    base: 8_578_730,
    bids: ordered(
      [
        { party: '7003', rate: 88.6194 },
        { party: '8301', rate: 88.6394 },
        { party: '7009', rate: 88.6702 },
        { party: '8302', rate: 89.0125 },
        { party: '8304', rate: 88.4 - 0.52 },
        ...others.filter(({ party }) => party !== '7003' && party !== '7009')
      ],
      floor
    )
  };
}

const OTHER_ITEMS: readonly (readonly AuctionItemAtom[])[] = [
  ['농산물'],
  ['가공식품'],
  ['김치류'],
  ['가금류'],
  ['수산물']
];

/** 늦은 개찰부터 선다. 육류는 달마다 하나, 다른 품목이 사이사이 섞이고 몇은 하한율 88%다. */
export function schoolRounds(): readonly Round[] {
  const meat = Array.from({ length: 22 }, (_unused, index) =>
    round({
      id: String(9_401 + index),
      seed: 211 + index * 13,
      openedAt: kstAt(-31 - index * 31),
      items: index === 4 ? ['육류', '가금류'] : ['육류'],
      floorRate: index === 6 || index === 13 ? '88.000' : '90.000'
    })
  );
  const others = Array.from({ length: 30 }, (_unused, index) =>
    round({
      id: String(9_501 + index),
      seed: 977 + index * 17,
      openedAt: kstAt(-9 - index * 23, 14),
      items: OTHER_ITEMS[index % OTHER_ITEMS.length]!,
      floorRate: index % 7 === 3 ? '88.000' : '90.000'
    })
  );
  return [
    openedRound(),
    round({
      id: LOW_FLOOR_ID,
      seed: 303,
      openedAt: kstAt(-1, 14),
      items: ['농산물'],
      floorRate: '88.000',
      own: 2
    }),
    round({ id: SINGLE_ID, seed: 307, openedAt: kstAt(-2, 14), items: ['곡류'], count: 1, own: 0 }),
    round({ id: SAME_DAY_ID, seed: 311, openedAt: kstAt(-1, 13), items: ['가금류'], own: 1 }),
    ...meat,
    ...others
  ].toSorted((a, b) => b.openedAt.localeCompare(a.openedAt));
}

/** 두 해보다 오래된 공고다. 열두 날마다 하나이고 셋 가운데 하나가 육류다. 한 해는 육류 공고가 없다. 첫 공고는 일곱 해쯤 앞이다. */
const OLDER_COUNT = 210;
const OLDER_FROM = 9_600;
const OLDER_ID = /^9[67]\d\d$/;
let older: { readonly day: string; readonly rounds: readonly Round[] } | null = null;

/** 공고마다 명단을 지어내느라 느려 하루에 한 번만 만든다. */
function olderRounds(): readonly Round[] {
  const day = kstAt(0);
  if (older?.day === day) return older.rounds;
  const rounds = Array.from({ length: OLDER_COUNT }, (_unused, index) => {
    const isMeat = index % 3 === 0 && (index < 90 || index >= 120);
    return round({
      id: String(OLDER_FROM + index),
      seed: 4_001 + index * 19,
      openedAt: kstAt(-800 - index * 12),
      items: isMeat ? ['육류'] : OTHER_ITEMS[index % OTHER_ITEMS.length]!,
      floorRate: index % 11 === 6 ? '88.000' : '90.000'
    });
  });
  older = { day, rounds };
  return rounds;
}

/** 지난 회차의 공고 하나를 찾는다. 오래된 공고는 그 번호를 물을 때만 만든다. */
export function pastRound(auctionId: string): Round | undefined {
  const rounds = OLDER_ID.test(auctionId) ? olderRounds() : schoolRounds();
  return rounds.find(({ id }) => id === auctionId);
}

function withoutHousehold(target: Round): Round {
  return {
    ...target,
    id: NOT_ENTERED_ID,
    bids: target.bids.filter(({ party }) => !isHousehold(party))
  };
}

/** 그 학교의 지난 회차다. 학교가 달라도 어제 개찰한 공고 하나만 다르다. */
export function roundsOf(organizationId: string | null): readonly Round[] {
  const rounds = [...schoolRounds(), ...olderRounds()];
  return organizationId === NOT_ENTERED_ORGANIZATION_ID
    ? rounds.map((target) => (target.id === OPENED_ID ? withoutHousehold(target) : target))
    : rounds;
}

export function winnerOf(target: Round): Bid | null {
  const [first] = target.bids;
  return first === undefined || first.rate < target.floor ? null : first;
}

/** 방식마다 그 공고에 냈을 값이다. 실제로 넣은 하한율 90% 공고에만 있다. */
export function modelRate(target: Round, party: string, modelId: string): number | null {
  if (modelId === 'national') {
    if (target.floorRate !== '90.000') return null;
    const count = target.bids.length;
    const factor = count < 10 ? 1.004 : count < 30 ? 0.9925 : count < 40 ? 0.9885 : 0.986;
    return fixed(90 * factor);
  }
  if (target.floorRate !== '90.000' || !target.bids.some((bid) => bid.party === party)) return null;
  if (target.id === OPENED_ID && party === '8301')
    return { k2: 88.6059, b0: 88.921, v6: 88.7402 }[modelId] ?? null;
  const next = random(
    Number(target.id) * 31 + Number(party) + (modelId === 'k2' ? 1 : modelId === 'b0' ? 2 : 3)
  );
  return fixed(
    target.floor + { k2: 0.02, b0: 0.1, v6: 0.06 }[modelId as 'k2']! + (next() - 0.12) * 0.72
  );
}

/** 개찰 전 공고에 사업장마다 주는 값이다. 한 계정의 사업장은 한 공고에서 서로 다른 값을 받는다(ADR 0148). 값을 내지 않는 하한율이면 null이다. */
export function offerRate(target: Round, party: string): number | null {
  if (target.floorRate !== '90.000') return null;
  return (
    modelRate(target, party, 'k2') ??
    fixed(target.floor + 0.04 + ((Number(party) * 37) % 23) * 0.041)
  );
}

/** 이 값을 넣었다면의 등수다(하한 아래면 0). 자기 줄은 빼고 견준다. */
export function replayRank(target: Round, party: string, rate: number): number {
  if (rate < target.floor) return 0;
  const lower = target.bids.filter(
    (bid) => bid.party !== party && bid.rate >= target.floor && bid.rate < rate
  );
  return lower.length + 1;
}

/** 경남 낙찰률 한 해치다. 하한율과 품목이 같은 공고의 분포를 흉내 낸다. */
export function regionRates(count: number, floorRate: number, shift = 0): readonly number[] {
  const next = random(count + floorRate);
  return Array.from({ length: count }, () =>
    fixed(floorRate - 1.8 + shift + (next() + next() + next()) * 1.2)
  );
}
