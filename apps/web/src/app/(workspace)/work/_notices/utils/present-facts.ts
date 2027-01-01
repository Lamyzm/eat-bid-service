/** @module 책임: 공고의 사실(품목, 기초금액, 하한율, 참가 제한 지역)을 목록 줄과 고른 공고 카드에 적을 글로 옮긴다. */
import type { OpenAuction } from '@/api/auctions';

import {
  areaNames,
  baseDigits,
  floorRateText,
  itemsOf,
  UNKNOWN,
  type NoticeLine
} from '@/app/(workspace)/work/_utils/present-notices';

/** 카드에는 지역 이름을 셋까지 적는다. 온 목록은 공고 상세에 있다. */
const AREAS_SHOWN = 3;

const won = (amount: string | null) =>
  amount === null || amount === UNKNOWN ? '기초금액 모름' : `${amount}원`;

export interface RowFacts {
  /** 자리가 모자라면 이 둘만 줄인다. 좁은 줄에는 짧은 쪽이 선다. */
  readonly subject: string;
  readonly brief: string;
  readonly rest: string;
  readonly base: string;
  readonly floor: string;
}

export function rowFacts(line: NoticeLine): RowFacts {
  const { subject, brief, areas, change, baseAmount, floorRate } = line;
  return {
    subject,
    brief,
    rest: ` ${[areas === UNKNOWN ? '지역 모름' : areas, ...(change === null ? [] : [change])].join(', ')}`,
    base: won(baseAmount),
    floor: `하한율 ${floorRate}`
  };
}

export interface CardFacts {
  /** 자리가 모자라면 이 글만 줄인다. */
  readonly subject: string;
  /** 품목이 없어 공고 제목을 적었다. 제목은 길어서 좁은 카드에서는 한 줄을 따로 쓴다. */
  readonly isTitle: boolean;
  readonly rest: string;
}

export function cardFacts(notice: OpenAuction): CardFacts {
  const areas = areaNames(notice) ?? [];
  const more = areas.length - AREAS_SHOWN;
  const base = won(baseDigits(notice));
  const rest = [
    base.startsWith('기초금액') ? base : `기초금액 ${base}`,
    `하한율 ${floorRateText(notice)}`,
    areas.length === 0
      ? '참가제한지역 모름'
      : `${areas.slice(0, AREAS_SHOWN).join(', ')}${more > 0 ? ` 외 ${more}곳` : ''}`
  ];
  const items = itemsOf(notice);
  return {
    subject: items ?? notice.title ?? '품목 미표시',
    isTitle: items === null && notice.title !== null,
    rest: ` ${rest.join(', ')}`
  };
}
