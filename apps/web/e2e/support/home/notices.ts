/**
 * 새 홈 시험의 마감 전 공고다. 내가 이미 넣은 개찰 전 공고(`source.ts`)는 그대로 들어 있고, 아직 넣지 않은 공고와 다른 지역·품목의 공고를 더한다. 홈의 `오늘 넣을 공고`는
 * 이 목록을 최근 넣은 지역과 품목으로 거른 수다. 이름과 번호는 모두 지어낸 것이다.
 */
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { HOUR, instantSecondsIso, kstDateOf, kstHourOf } from '../open-auction-rows';
import { RECENT_LABELS, WORK_SIDOS, workArea } from '../work/areas';
import type { WorkNotice } from '../work/notices';
import type { HomeAccountScene } from './account';
import { HOME_NOW, HOME_TODAY, type SourceAuction } from './source';

const NOW = Date.parse(HOME_NOW);
const DAY = 24 * HOUR;
/** 오늘부터 날마다의 몫이다. 크리스마스와 주말에는 마감이 없다. */
const DAY_SHARES = [1, 0.8, 0, 0, 0, 0.6, 0.5, 0.3] as const;
/** 개찰 시각이다. 마감은 한 시간 앞이라 오늘의 첫 칸은 지금(11:24)보다 뒤에 마감한다. */
const OPENING_HOURS = [13, 14, 14, 15, 15, 15, 16, 16, 17] as const;
const NATIONWIDE_PER_DAY = 340;

const SCHOOLS = [
  '솔잎초등학교',
  '은빛중학교',
  '노을고등학교',
  '가람유치원',
  '꿈터초등학교',
  '산들중학교',
  '별하초등학교',
  '한결고등학교',
  '늘봄초등학교병설유치원',
  '도란초등학교',
  '물푸레중학교',
  '한마음과학기술고등학교',
  '이든초등학교',
  '다온중학교',
  '참샘초등학교',
  '모아초등학교'
] as const;
const OTHER_ITEMS: readonly (readonly AuctionItemAtom[])[] = [
  ['가공식품'],
  ['농산물'],
  ['수산물'],
  ['김치류'],
  ['육류'],
  ['육류', '가금류']
];
/** 최근 넣은 지역이 있는 시도다. 다른 지역의 공고를 만들 때 뺀다. */
const RECENT_SIDOS = new Set(RECENT_LABELS.map((label) => label.split('/')[0]));

interface Draft {
  readonly auctionId: string;
  readonly school: string;
  readonly opensAt: number;
  /** 따로 주지 않으면 개찰 한 시간 전이다. */
  readonly closesAt?: number;
  readonly items: readonly AuctionItemAtom[];
  readonly areas: WorkNotice['wire']['eligibilityAreas'];
  readonly base: number;
  readonly floor: '90.000' | '88.000';
}

function noticeOf(draft: Draft): WorkNotice {
  const { auctionId, school, opensAt, items, areas, base, floor } = draft;
  const closesAt = instantSecondsIso(draft.closesAt ?? opensAt - HOUR);
  return {
    items,
    closesOn: kstDateOf(closesAt),
    closesHour: kstHourOf(closesAt),
    announcedOn: '2026-12-21',
    wire: {
      auctionAttemptId: auctionId,
      title: `${school} 2027년 1월 학교급식 식재료(${items[0] ?? '축산물'}) 구매 소액수의 견적 제출`,
      organization: {
        organizationId: String(50_000 + (Number(auctionId) % 700)),
        label: school,
        type: 'school'
      },
      itemLabel: items.join(' , '),
      displayBidNo: `2026-${auctionId}`,
      soloBidMethod: null,
      changeKind: {
        codeValueId: '66002',
        code: '002',
        scheme: 'eat:announcement-change-kind',
        label: '일반공고'
      },
      floorRate: { value: floor, unit: 'percentage-points' },
      region: null,
      eligibilityAreas: areas,
      termsRevisionId: String(8_600_000 + Number(auctionId)),
      closesAt,
      baseAmount: { amount: `${base}.00`, currency: 'KRW' },
      bidCount: Number(auctionId) % 40,
      observedAt: instantSecondsIso(NOW - 6 * 60_000),
      sourceLastChangedAt: null,
      orgSummary: null,
      opensAt: instantSecondsIso(opensAt)
    }
  };
}

const openingOf = (days: number, order: number) =>
  Date.parse(`${HOME_TODAY}T00:00:00Z`) +
  days * DAY +
  (OPENING_HOURS[(order * 7 + days) % OPENING_HOURS.length]! - 9) * HOUR;

/** 최근 넣은 지역과 품목의, 아직 넣지 않은 공고다. 여섯에 하나는 하한율 88%다. */
function nearNotices(businesses: number): readonly WorkNotice[] {
  const perDay = Math.round(3 + businesses * 1.2);
  return DAY_SHARES.flatMap((share, days) =>
    Array.from({ length: Math.round(perDay * share) }, (_, order) => {
      const at = days * 100 + order;
      return noticeOf({
        auctionId: String(860_001 + at),
        school: SCHOOLS[(order * 5 + days) % SCHOOLS.length]!,
        opensAt: openingOf(days, order),
        items: order % 3 === 0 ? ['육류', '가금류'] : ['육류'],
        areas: [workArea(RECENT_LABELS[order % RECENT_LABELS.length]!)],
        base: 1_900_000 + ((at * 7_919) % 900) * 13_000,
        floor: order % 6 === 5 ? '88.000' : '90.000'
      });
    })
  );
}

/** 다른 지역의 공고다. 넣은 적 없는 계정은 지역을 정하지 않아 이 공고도 함께 본다. */
function farNotices(): readonly WorkNotice[] {
  const areas = WORK_SIDOS.filter(({ name }) => !RECENT_SIDOS.has(name)).flatMap(
    ({ whole, sigungus }) => [whole, ...sigungus.map(({ area }) => area)]
  );
  return DAY_SHARES.flatMap((share, days) =>
    Array.from({ length: Math.round(NATIONWIDE_PER_DAY * share) }, (_, order) => {
      const at = days * 1_000 + order;
      return noticeOf({
        auctionId: String(870_001 + at),
        school: SCHOOLS[(order * 3 + days) % SCHOOLS.length]!,
        opensAt: openingOf(days, order),
        items: OTHER_ITEMS[order % OTHER_ITEMS.length]!,
        areas: [areas[(at * 11) % areas.length]!],
        base: 1_200_000 + ((at * 104_729) % 4_000) * 11_000,
        floor: order % 5 === 0 ? '88.000' : '90.000'
      });
    })
  );
}

/** 내가 넣은 개찰 전 공고 가운데 아직 마감하지 않은 것이다. */
const enteredNotices = (auctions: readonly SourceAuction[]): readonly WorkNotice[] =>
  auctions
    .filter(({ stage }) => stage === 'before-opening')
    .map(({ auctionId, school, openedAt, closesAt, base }) =>
      noticeOf({
        auctionId,
        school,
        opensAt: Date.parse(openedAt),
        closesAt: Date.parse(closesAt),
        items: ['육류'],
        areas: [workArea(RECENT_LABELS[Number(auctionId) % RECENT_LABELS.length]!)],
        base,
        floor: '90.000'
      })
    );

/** 오늘 남은 마감이 없는 장면이다. */
const NOTHING_TODAY = new Set<HomeAccountScene>(['tomorrow', 'done']);

/** 마감이 빠른 차례다. */
export function homeNotices(
  scene: HomeAccountScene,
  businesses: number,
  auctions: readonly SourceAuction[]
): readonly WorkNotice[] {
  return [...enteredNotices(auctions), ...nearNotices(businesses), ...farNotices()]
    .filter(
      ({ wire, closesOn }) =>
        Date.parse(wire.closesAt!) > NOW && !(NOTHING_TODAY.has(scene) && closesOn === HOME_TODAY)
    )
    .toSorted(
      (left, right) =>
        Date.parse(left.wire.closesAt!) - Date.parse(right.wire.closesAt!) ||
        Number(left.wire.auctionAttemptId) - Number(right.wire.auctionAttemptId)
    );
}
