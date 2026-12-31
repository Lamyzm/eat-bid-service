/**
 * 새 홈 브라우저 시험의 원천 줄이다. 공고마다 하한·다른 업체의 최저 값·내 사업장이 넣은 값·방식마다의 값을 정해 두고, 화면 숫자는 모두 이 줄에서
 * 센다(`tally.ts`). 그래서 화면에 보인 숫자를 이 줄에서 다시 세어 맞출 수 있다.
 *
 * 이름·번호·금액은 모두 지어낸 것이다. 씨앗이 같으면 줄도 같고, 지금은 2026년 12월 23일 11시 24분(KST)으로 고정한다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { noticePercent } from '../notice-value';

export const HOME_NOW = '2026-12-23T02:24:12Z';
export const HOME_TODAY = '2026-12-23';
export const HOME_MONTH = '2026-12';
/** 새 홈이 읽는 넣을 공고의 build다. 수집 표지와 공고 요약이 다른 번호를 답하면 시계 칸이 표지를 읽을 때마다 공고를 다시 읽는다. */
export const HOME_NOTICE_BUILD = '7001';
const FIRST_DAY = '2025-10-01';
const LAST_DAY = '2026-12-31';
const DAY = 86_400_000;
const MINUTE = 60_000;
/** 사업장 번호는 여기서부터 하나씩 는다(`account.ts`). */
const FIRST_BUSINESS = 301;

/** 값은 기초금액 대비 %의 만분의 일 정수다(89.3500% → 893500). 소수로 세면 같은 값이 다르게 나온다. */
export type Rate = number;
export const METHODS = ['k2', 'b0', 'v6'] as const;
export type Method = (typeof METHODS)[number];

export interface SourceBid {
  readonly businessId: string;
  readonly supplierPartyId: string;
  readonly rate: Rate;
  readonly rank: number | null;
  readonly values: Readonly<Record<Method, Rate | null>>;
  /** 그 달에 이 사업장이 고른 방식이다. */
  readonly chosen: Method;
}

export interface SourceAuction {
  readonly auctionId: string;
  readonly day: string;
  readonly hour: number;
  readonly openedAt: string;
  readonly closesAt: string;
  readonly organizationId: string;
  readonly school: string;
  /** 원천에는 품목을 적지 않은 공고가 있다. 화면은 그 자리에 제목을 보인다. */
  readonly itemLabel: string | null;
  readonly title: string;
  readonly base: number;
  readonly floor: Rate;
  readonly bidderCount: number;
  readonly stage: 'before-opening' | 'roster-pending' | 'awarded' | 'failed' | 'unknown';
  /** 내 사업장 말고 하한 위 최저를 낸 업체다. */
  readonly rival: { readonly supplierPartyId: string; readonly name: string; readonly rate: Rate };
  readonly publishedAt: string | null;
  readonly bids: readonly SourceBid[];
}

const RIVALS = [
  '주식회사 가나푸드',
  '다라유통',
  '마바축산',
  '(주)사아식품',
  '자차농산',
  '카타수산',
  '파하미트',
  '너른들축산',
  '별빛식품',
  '물결수산',
  '농업회사법인 아침뜰유통 주식회사',
  '도담미트',
  '온새미로식품',
  '솔바람축산',
  '느티나무농산',
  '햇살마루푸드',
  '초록언덕유통',
  '은하수미트',
  '돌담길식품',
  '봄비농산',
  '달무리수산',
  '큰가람축산',
  '새녘푸드',
  '꽃샘유통'
] as const;

const SCHOOLS = [
  '새봄초등학교',
  '가온중학교',
  '누리고등학교',
  '다솜유치원',
  '라온초등학교',
  '마루중학교',
  '바른고등학교',
  '한울가람과학기술고등학교',
  '사랑채어린이집',
  '아라초등학교병설유치원',
  '자람중학교',
  '차오름초등학교',
  '큰솔고등학교',
  '타래초등학교',
  '푸른내중학교',
  '하늘빛초등학교',
  '햇살고등학교',
  '여울초등학교',
  '윤슬중학교',
  '미리내초등학교'
] as const;

const ITEMS = [
  '육류',
  '육류',
  '육류',
  '가공식품',
  '농산물',
  '수산물',
  '김치류',
  '농산물 , 수산물 , 육류 , 가공식품'
] as const;

/** 개찰이 몰리는 시각이 앞에 여러 번 나온다. */
const HOURS = [10, 10, 10, 11, 11, 11, 11, 14, 14, 14, 9, 13, 15, 16] as const;

function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** 초로 내린다. 밀리초를 남기면 끝자리가 0인 시각을 계약이 거절한다. */
const instant = (millis: number) => `${new Date(millis).toISOString().slice(0, 19)}Z`;

function workDays(): readonly string[] {
  const days: string[] = [];
  for (let at = Date.parse(FIRST_DAY); at <= Date.parse(LAST_DAY); at += DAY) {
    const weekday = new Date(at).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

/** 원천 줄이 달라지는 장면이다. */
export const HOME_SCENES = [
  'usual',
  'off',
  'tomorrow',
  'zero',
  'away',
  'busy',
  'packed',
  'done',
  'solo',
  'varied'
] as const;
export type HomeScene = (typeof HOME_SCENES)[number];

/** 이번 달에 이미 개찰한 날의 공고를 이만큼 곱한다. */
const CROWD: Readonly<Partial<Record<HomeScene, number>>> = { busy: 3, packed: 6 };

/**
 * 사업장이 그 달에 고른 방식이다. 보통 계정은 모든 사업장이 같은 달에 방식을 바꿨고(B0, 6월부터 V6, 10월부터 K2), `solo`는 늘 K2, `varied`는 같은 달에도
 * 사업장마다 다르다(K2와 V6). 숫자를 세는 자리와 `selectedSource` 응답이 함께 읽는다.
 */
function chosenMethodOf(scene: HomeScene, businessId: string, month: string): Method {
  if (scene === 'solo') return 'k2';
  if (scene === 'varied') return Number(businessId) % 2 === 1 ? 'k2' : 'v6';
  if (month <= '2026-05') return 'b0';
  return month <= '2026-09' ? 'v6' : 'k2';
}

/** 사업장 수에 맞춰 하루 공고 수를 늘린다. 개찰 전 공고는 확장이 본 것만 있어 사흘 뒤부터는 드물다. */
function auctionsOn(day: string, businesses: number, random: () => number): number {
  const usual = Math.round(businesses * (1.6 + random() * 1.4));
  if (day <= HOME_TODAY) return Math.max(1, usual);
  const ahead = (Date.parse(day) - Date.parse(HOME_TODAY)) / DAY;
  return Math.round(usual / (ahead * 2 + 1));
}

type Linked = { readonly businessId: string; readonly supplierPartyId: string };

export function linkedBusinesses(
  businesses: MyBusinessesV1Response['businesses']
): readonly Linked[] {
  return businesses.flatMap((business) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            supplierPartyId: business.supplier.supplierPartyId
          }
        ]
      : []
  );
}

/** 개찰 한 시간 전에 마감한다. 9시에 개찰하는 공고는 전날 17시에 마감한다. */
const closingOf = (openedAt: number, hour: number) =>
  openedAt - (hour === 9 ? 16 : 1) * 60 * MINUTE;

function pickBidders(businesses: readonly Linked[], random: () => number): readonly Linked[] {
  const left = [...businesses];
  const count = random() < 0.68 ? 1 : 2 + Math.floor(random() * 2);
  const picked: Linked[] = [];
  while (picked.length < count && left.length > 0)
    picked.push(...left.splice(Math.floor(random() * left.length), 1));
  return picked;
}

/** 다른 방식의 값은 드물게 비어 있다. 고른 방식은 값을 내지 못한 공고에 B0 값을 냈다 — 비워 두면 그 달의 추천이 어느 방식과도 같지 않게 된다. */
function valuesOf(
  { floor, offered, chosen }: { floor: Rate; offered: boolean; chosen: Method },
  random: () => number
): SourceBid['values'] {
  const around = (low: number, high: number) =>
    offered && random() > 0.03 ? floor + Math.round(low + random() * (high - low)) : null;
  const values = {
    k2: around(-4_000, 14_000),
    b0: around(-6_000, 18_000),
    v6: around(-5_000, 15_000)
  };
  return { ...values, [chosen]: values[chosen] ?? values.b0 };
}

function stageOf(openedAt: number, publishedAt: number, random: () => number) {
  const now = Date.parse(HOME_NOW);
  if (openedAt > now) return 'before-opening';
  if (publishedAt > now) return 'roster-pending';
  const roll = random();
  return roll < 0.02 ? 'failed' : roll < 0.03 ? 'unknown' : 'awarded';
}

/** 개찰 전 공고에는 추천을 그대로 넣은 곳이 많고, 넷에 하나는 조금 다르게 넣었다. */
export function enteredRate(auctionId: string, businessId: string): Rate {
  const index = Number(businessId) - FIRST_BUSINESS;
  const recommended = Math.round(noticePercent(auctionId, index) * 10_000);
  return (Number(auctionId) + index) % 4 === 0 ? recommended + 713 : recommended;
}

export function homeSource(
  businesses: readonly Linked[],
  scene: HomeScene
): readonly SourceAuction[] {
  if (scene === 'zero' || businesses.length === 0) return [];
  const random = randomFrom(1179 + businesses.length);
  const auctions: SourceAuction[] = [];
  for (const day of workDays()) {
    const crowd = day >= HOME_MONTH && day <= HOME_TODAY ? (CROWD[scene] ?? 1) : 1;
    const count = auctionsOn(day, businesses.length, random) * crowd;
    for (let index = 0; index < count; index += 1) {
      const hour = HOURS[Math.floor(random() * HOURS.length)]!;
      const openedAt = Date.parse(`${day}T00:00:00Z`) + (hour - 9) * 60 * MINUTE;
      const publishedAt = openedAt + Math.round((20 + random() * 9) * MINUTE);
      const floor = 880_000 + Math.round(random() * 35_000);
      // 하한이 90%가 아닌 공고는 값을 내지 않아 견준 공고에 들지 않는다.
      const offered = random() > 0.1;
      const rivalAt = Math.floor(random() ** 1.6 * RIVALS.length);
      const school = Math.floor(random() * SCHOOLS.length);
      const bidderCount = 18 + Math.floor(random() * 60);
      const stage = stageOf(openedAt, publishedAt, random);
      const item = ITEMS[Math.floor(random() * ITEMS.length)]!;
      const untold = auctions.length % 9 === 4;
      const auctionId = String(800_001 + auctions.length);
      const auction: SourceAuction = {
        auctionId,
        day,
        hour,
        openedAt: instant(openedAt),
        closesAt: instant(closingOf(openedAt, hour)),
        organizationId: String(900 + school),
        school: SCHOOLS[school]!,
        itemLabel: untold ? null : item,
        title: untold
          ? `${SCHOOLS[school]!} 2027년 1월 학교급식 식재료 구매 입찰 공고`
          : `${SCHOOLS[school]!} ${item} 구매`,
        base: 600_000 + Math.round(random() ** 2 * 1_400) * 10_000,
        floor,
        bidderCount,
        stage,
        rival: {
          supplierPartyId: String(9_001 + rivalAt),
          name: RIVALS[rivalAt]!,
          rate: floor + 1 + Math.round(random() ** 2 * 4_000)
        },
        publishedAt:
          stage === 'before-opening' || stage === 'roster-pending' ? null : instant(publishedAt),
        bids: pickBidders(businesses, random).map((business) => {
          const chosen = chosenMethodOf(scene, business.businessId, day.slice(0, 7));
          // 자릿수를 빠뜨린 투찰이 실제로 있다. 값 자가 한쪽으로 눌리는지 본다.
          const drawn = random() < 0.004 ? 88_000 : floor + Math.round(-6_000 + random() * 30_000);
          return {
            ...business,
            rate: stage === 'before-opening' ? enteredRate(auctionId, business.businessId) : drawn,
            rank: random() < 0.1 ? null : 1 + Math.floor(random() * bidderCount),
            values: valuesOf({ floor, offered, chosen }, random),
            chosen
          };
        })
      };
      const hidden =
        (scene === 'off' && stage === 'before-opening') ||
        (scene === 'done' && stage === 'before-opening' && day === HOME_TODAY) ||
        (scene === 'tomorrow' && day === HOME_TODAY) ||
        (scene === 'away' && day >= HOME_MONTH);
      if (!hidden) auctions.push(auction);
    }
  }
  return auctions;
}
