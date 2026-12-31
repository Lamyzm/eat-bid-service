/**
 * 전국 개찰(`/openings`, #1453) 시험의 원천 줄이다. 날마다 공고 수와 섞인 결과를 정해 두고, 공고마다 하한·명단·내 사업장이 넣은 값을 만든다. 응답의 수와
 * 점은 모두 이 줄에서 센다(`responses.ts`). 이름·번호·금액은 모두 지어낸 것이고, 씨앗이 같으면 줄도 같다.
 */
import {
  FIXTURE_SIDOS,
  sidoId,
  sigunguId
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import { REPLAY_SCENES, staged, type ReplayScene } from './replay-scenes';

const DAY = 86_400_000;
const MINUTE = 60_000;
const NOTICES_PER_DAY = 100_000;

/** 개찰이 끝난 날, 이른 아침이라 결과가 몇 건뿐인 오늘, 유찰과 결과 모름만 있는 날, 다시 보기의 상태를 하나씩 담은 날(#1294)이다. */
type Mix = 'settled' | 'early' | 'nothing-drawn' | 'replays';

/** 오늘에서 며칠 앞의 날인지로 고른다. 시험은 `openingDayAt`으로 같은 날을 찾는다. */
export const OPENING_DAYS = {
  /** 결과가 적어 이전 개찰일이 먼저 열린다. */
  today: { ago: 0, count: 153, mix: 'early' },
  /** 주소에 날짜가 없을 때 여는 날이다. */
  usual: { ago: 1, count: 74, mix: 'settled' },
  /** 성수기다. 내 시도로 좁혀 연다. */
  crowded: { ago: 4, count: 2_473, mix: 'settled' },
  /** 줄마다 학교 이름과 낙찰값이 선다. */
  few: { ago: 5, count: 9, mix: 'settled' },
  single: { ago: 6, count: 1, mix: 'settled' },
  nothingDrawn: { ago: 7, count: 6, mix: 'nothing-drawn' },
  /** 공고의 차례는 `REPLAY_SCENES`와 같다. */
  replays: { ago: 9, count: REPLAY_SCENES.length, mix: 'replays' }
} as const satisfies Readonly<
  Record<string, { readonly ago: number; readonly count: number; readonly mix: Mix }>
>;
const OLDER_DAYS = 90;

export interface OpeningBid {
  readonly supplierPartyId: string;
  /** 이름을 내린 업체는 null이다. */
  readonly name: string | null;
  readonly won: number;
  /** 개찰 며칠 앞에 넣은 시각이다. */
  readonly submittedAt: string;
  readonly withdrawn?: true;
}

export interface OpeningNoticeSource {
  readonly auctionId: string;
  readonly school: string | null;
  readonly title: string;
  readonly itemLabel: string | null;
  readonly sidoId: string | null;
  readonly sigunguId: string | null;
  readonly openedAt: string;
  readonly base: number;
  readonly planned: number;
  readonly floorRate: string | null;
  readonly state: 'scheduled' | 'roster-pending' | 'failed' | 'unknown' | 'awarded';
  /** 하한 금액이다(원). 모르면 null이다. */
  readonly floorWon: number | null;
  /** 낮은 값부터다. 결과가 없는 공고는 비어 있다. */
  readonly bids: readonly OpeningBid[];
  readonly winner: OpeningBid | null;
  /** 다시 보기의 상태를 담은 날에만 있다. */
  readonly scene?: ReplayScene;
}

export interface MySupplier {
  readonly businessId: string;
  readonly supplierPartyId: string;
  readonly name: string;
}

const HEADS =
  '가온 누리 다솜 라온 마루 바른 새봄 아라 자람 차오름 큰솔 타래 푸른내 하늘빛 햇살 여울 윤슬 미리내 한울 단비 예그린 도담 솔빛 별하 은하 가람 늘봄 초롱 슬기 보람'.split(
    ' '
  );
const KINDS = ['초등학교', '초등학교', '초등학교', '중학교', '중학교', '고등학교', '유치원'];
const FIRMS =
  '(주)해들푸드|가나푸드|다라유통|마바축산|(주)사아식품|자차농산|카타수산|파하미트|너른들축산|별빛식품|물결수산|농업회사법인 아침뜰유통 주식회사|도담미트|온새미로식품|솔바람축산|느티나무농산|햇살마루푸드|초록언덕유통|은하수미트|돌담길식품|봄비농산|달무리수산|큰가람축산|새녘푸드|꽃샘유통'.split(
    '|'
  );
const ITEMS = ['축산물', '육류', '농산물', '수산물', '가공식품', '김치류', null] as const;
const HOURS = [10, 10, 10, 11, 11, 11, 11, 14, 14, 15, 16] as const;

export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const pick = <Value>(values: readonly Value[], random: () => number): Value =>
  values[Math.floor(random() * values.length)]!;
/** 밀리초를 남기면 끝자리가 0인 시각을 계약이 거절한다. */
const instant = (millis: number) => `${new Date(millis).toISOString().slice(0, 19)}Z`;

/** 화면은 진짜 시계로 오늘을 정하므로 시험 자료도 돌리는 날을 오늘로 삼는다. */
export const kstToday = (now = Date.now()) =>
  new Date(now + 9 * 60 * MINUTE).toISOString().slice(0, 10);

const daysAgo = (ago: number, today: string) =>
  new Date(Date.parse(today) - ago * DAY).toISOString().slice(0, 10);

export const openingDayAt = (name: keyof typeof OPENING_DAYS, today = kstToday()): string =>
  daysAgo(OPENING_DAYS[name].ago, today);

export interface PlannedDay {
  readonly day: string;
  readonly ago: number;
  readonly count: number;
  readonly mix: Mix;
}

/** 이른 날부터다. 엿새마다 하루는 개찰이 없다. */
export function plannedDays(today = kstToday()): readonly PlannedDay[] {
  const named = Object.values(OPENING_DAYS);
  const older = Array.from({ length: OLDER_DAYS }, (_, index) => index + 10)
    .filter((ago) => ago % 6 !== 0)
    .map((ago) => ({ ago, count: 40 + ((ago * 37) % 190), mix: 'settled' as const }));
  return [...named, ...older]
    .map((entry) => ({ ...entry, day: daysAgo(entry.ago, today) }))
    .toSorted((left, right) => left.day.localeCompare(right.day));
}

const SIDO_WEIGHTS = FIXTURE_SIDOS.flatMap((sido) =>
  Array.from({ length: Math.max(1, Math.round(sido.openings / 40)) }, () => sido)
);
const HOME = FIXTURE_SIDOS.find(({ name }) => name === '경남') ?? FIXTURE_SIDOS[0]!;
export const HOME_SIDO = { id: sidoId(HOME.code), name: HOME.name } as const;

const cache = new Map<string, readonly OpeningNoticeSource[]>();

export function noticesOn(
  { day, ago, count, mix }: PlannedDay,
  mine: readonly MySupplier[]
): readonly OpeningNoticeSource[] {
  // 서버가 켜진 채 자정을 넘기면 같은 날짜가 며칠 앞인지 달라져 다른 공고가 된다.
  const key = `${day} ${ago} ${mine.length}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const random = randomFrom(1_453 + ago);
  const notices = Array.from({ length: count }, (_, index) =>
    mix === 'replays'
      ? staged(REPLAY_SCENES[index]!, (fixed) =>
          noticeOf({ day, ago, index, mix, mine, random, ownEvery: 1, fixed })
        )
      : noticeOf({
          day,
          ago,
          index,
          mix,
          mine,
          random,
          ownEvery: Math.max(7, Math.floor(count / 12))
        })
  ).toSorted(
    (left, right) =>
      left.openedAt.localeCompare(right.openedAt) ||
      Number(left.auctionId) - Number(right.auctionId)
  );
  cache.set(key, notices);
  return notices;
}

/** 오늘 개찰 전인 공고만 있는 시도다. 어느 시도인지는 씨앗이 정하므로 코드로 적어 두지 않는다. */
export function waitingSidoToday(): string {
  const today = plannedDays().find(({ ago }) => ago === OPENING_DAYS.today.ago);
  const notices = today === undefined ? [] : noticesOn(today, []);
  const drawn = new Set(
    notices.filter(({ state }) => state !== 'scheduled').map((notice) => notice.sidoId)
  );
  const waiting = notices.find((notice) => notice.sidoId !== null && !drawn.has(notice.sidoId));
  if (waiting?.sidoId) return waiting.sidoId;
  throw new Error('오늘 개찰 전인 공고만 있는 시도가 시험 자료에 없습니다.');
}

/** 공고 id에서 날을 되찾는다. 명단만 묻는 요청에는 날이 없다. */
export function plannedDayOf(auctionId: string): PlannedDay | undefined {
  const ago = Math.floor(Number(auctionId) / NOTICES_PER_DAY) - 71;
  return plannedDays().find((entry) => entry.ago === ago);
}

function stateOf(mix: Mix, index: number, random: () => number): OpeningNoticeSource['state'] {
  const roll = random();
  if (mix === 'early') return index < 8 ? 'awarded' : index < 13 ? 'roster-pending' : 'scheduled';
  if (mix === 'nothing-drawn') return index % 3 === 0 ? 'unknown' : 'failed';
  if (mix === 'replays') return 'awarded';
  if (index < 2) return 'awarded';
  return roll < 0.05 ? 'failed' : roll < 0.065 ? 'unknown' : 'awarded';
}

/** 다시 보기의 상태마다 정해 두는 값이다. 없으면 씨앗이 고른다. */
export interface Fixed {
  readonly own?: boolean;
  readonly floorRate?: string | null;
}

function noticeOf({
  day,
  ago,
  index,
  mix,
  mine,
  random,
  ownEvery,
  fixed = {}
}: {
  readonly day: string;
  readonly ago: number;
  readonly index: number;
  readonly mix: Mix;
  readonly mine: readonly MySupplier[];
  readonly random: () => number;
  /** 이만큼에 하나를 내 사업장이 넣었다. 하루에 열두 건쯤이다. */
  readonly ownEvery: number;
  readonly fixed?: Fixed;
}): OpeningNoticeSource {
  const state = stateOf(mix, index, random);
  const own = fixed.own ?? (index % ownEvery === 1 || (index === 0 && mix === 'settled'));
  const sido = own ? HOME : pick(SIDO_WEIGHTS, random);
  const [sigungu] = pick(sido.sigungus, random);
  const hour = mix === 'early' ? (index < 13 ? 9 : 16) : pick(HOURS, random);
  const openedAt = Date.parse(`${day}T00:00:00Z`) + (hour - 9) * 60 * MINUTE;
  const school = `${pick(HEADS, random)}${pick(KINDS, random)}`;
  const itemLabel = pick(ITEMS, random);
  const base = 600_000 + Math.round(random() ** 2 * 5_000) * 10_000;
  const planned = Math.round(base * (0.985 + random() * 0.03));
  const kind = random();
  const usual =
    index === 0 || kind < 0.72 ? '90.000' : kind < 0.97 ? '88.000' : kind < 0.99 ? '80.495' : null;
  const floorRate = fixed.floorRate === undefined ? usual : fixed.floorRate;
  const floorWon = floorRate === null ? null : Math.ceil((planned * Number(floorRate)) / 100);
  const hasRoster = state === 'awarded' || state === 'unknown';
  const bids = hasRoster
    ? bidsOf({ base, floorWon: floorWon ?? Math.round(base * 0.9), openedAt, own, mine, random })
    : [];
  return {
    auctionId: String((ago + 71) * NOTICES_PER_DAY + index + 1),
    // 학교를 읽지 못한 공고와, 어느 지역인지 모르는 공고가 드물게 있다.
    school: index > 2 && random() < 0.01 ? null : school,
    title: `${school} 12월 학교급식 ${itemLabel ?? '식재료'} 구매 소액수의 견적 제출 공고`,
    itemLabel,
    sidoId: index > 2 && random() < 0.005 ? null : sidoId(sido.code),
    sigunguId: sigunguId(sigungu),
    openedAt: instant(openedAt),
    base,
    planned,
    floorRate,
    state,
    floorWon,
    bids,
    winner:
      state === 'awarded'
        ? (bids.find(({ won }) => floorWon === null || won >= floorWon) ?? null)
        : null
  };
}

function bidsOf({
  base,
  floorWon,
  openedAt,
  own,
  mine,
  random
}: {
  readonly base: number;
  readonly floorWon: number;
  readonly openedAt: number;
  readonly own: boolean;
  readonly mine: readonly MySupplier[];
  readonly random: () => number;
}): readonly OpeningBid[] {
  const count = 4 + Math.floor(random() ** 1.5 * 70);
  const submittedAt = (from: () => number) =>
    instant(openedAt - Math.round((1 + from() * 72) * 60 * MINUTE));
  const others = Array.from({ length: count }, (_, index) => {
    const firm = Math.floor(random() * 900);
    const below = index > 0 && random() < 0.22;
    const gap = below ? -(random() ** 1.6) * 0.014 : random() ** 1.8 * 0.032;
    return {
      supplierPartyId: String(9_100 + firm),
      name:
        firm < FIRMS.length
          ? FIRMS[firm]!
          : `${pick(HEADS, random)}${firm % 2 ? '유통' : '푸드'} ${firm}`,
      gap
    };
  }).map((bid) => ({ ...bid, submittedAt: submittedAt(random) }));
  // 계정의 업체 수가 달라도 다음 공고의 학교와 값이 그대로이게, 내 값은 따로 뽑는다.
  const ownRandom = randomFrom(base + count);
  const ours = own
    ? mine.slice(0, 1 + Math.floor(ownRandom() * 3)).map(({ supplierPartyId, name }) => ({
        supplierPartyId,
        name,
        gap: ownRandom() < 0.2 ? -ownRandom() * 0.006 : ownRandom() ** 2 * 0.02,
        submittedAt: submittedAt(ownRandom)
      }))
    : [];
  return [...others, ...ours]
    .map(({ gap, ...bid }) => ({ ...bid, won: Math.round(floorWon + gap * base) }))
    .toSorted((left, right) => left.won - right.won);
}
