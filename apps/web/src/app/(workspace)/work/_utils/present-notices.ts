/** @module 책임: 목록 줄을 표의 한 줄 글로 옮긴다. 관측하지 못한 칸은 `모름`이고, 품목이 적히지 않은 공고는 공고 제목을 보인다. */
import type { OpenAuction } from '@/api/auctions';
import { groupDigits } from '@/shared/lib/number-format';

import { areaFullName, areaOf } from '@/entities/open-notice/utils/areas';
import { kstDayOf, timeText } from '@/app/(workspace)/work/_utils/day-text';

export interface NoticeLine {
  readonly id: string;
  readonly day: string | null;
  readonly time: string;
  readonly school: string;
  readonly subject: string;
  /** 좁은 줄에 적는 품목이다. 셋이 넘으면 `농산물 외 3개`로 줄인다. 품목이 없는 공고의 제목은 줄이면 무엇을 사는 공고인지 알 수 없어 쓰지 않는다. */
  readonly brief: string;
  readonly areas: string;
  readonly change: '재공고' | '변경' | null;
  readonly floorRate: string;
  readonly baseAmount: string;
}

export const UNKNOWN = '모름';
const REBID = '003';
const AMENDED = '001';
/** 품목이 적히지 않은 공고를 부르는 이름이다. */
export const NO_ITEM = '품목 미표시';
/** 좁은 줄에 이름을 다 적는 품목 수다. */
const ITEMS_SHOWN = 2;

export function schoolOf(notice: OpenAuction): string {
  return notice.organization?.label ?? '기관 모름';
}

/** `육류 , 가금류` 같은 원천 띄어쓰기를 고른다. */
const itemNames = (notice: OpenAuction): readonly string[] =>
  notice.itemLabel?.split(',').map((item) => item.trim()) ?? [];

export function itemsOf(notice: OpenAuction): string | null {
  return notice.itemLabel === null ? null : itemNames(notice).join(', ');
}

function briefOf(notice: OpenAuction): string {
  const names = itemNames(notice);
  return names.length <= ITEMS_SHOWN
    ? names.join(', ') || NO_ITEM
    : `${names[0]} 외 ${names.length - 1}개`;
}

export function areaNames(notice: OpenAuction): readonly string[] | null {
  return notice.eligibilityAreas?.map((area) => areaFullName(areaOf(area))) ?? null;
}

/** 하한율은 소수 끝의 0을 뗀다: `90.0000` → `90%`. */
export function floorRateText(notice: OpenAuction): string {
  const value = notice.floorRate?.value;
  return value === undefined ? UNKNOWN : `${value.replace(/\.?0+$/, '')}%`;
}

export function baseDigits(notice: OpenAuction): string | null {
  const amount = notice.baseAmount?.amount;
  return amount === undefined ? null : groupDigits(amount.split('.')[0] ?? amount);
}

function changeOf(notice: OpenAuction): NoticeLine['change'] {
  switch (notice.changeKind?.code) {
    case REBID:
      return '재공고';
    case AMENDED:
      return '변경';
    default:
      return null;
  }
}

function areasText(notice: OpenAuction): string {
  const names = areaNames(notice);
  const [first] = names ?? [];
  if (names === null || first === undefined) return UNKNOWN;
  return names.length === 1 ? first : `${first} 외 ${names.length - 1}곳`;
}

export function presentNotice(notice: OpenAuction): NoticeLine {
  return {
    id: notice.auctionAttemptId,
    day: notice.closesAt === null ? null : kstDayOf(notice.closesAt),
    time: notice.closesAt === null ? UNKNOWN : timeText(notice.closesAt),
    school: schoolOf(notice),
    subject: itemsOf(notice) ?? notice.title ?? NO_ITEM,
    brief: briefOf(notice),
    areas: areasText(notice),
    change: changeOf(notice),
    floorRate: floorRateText(notice),
    baseAmount: baseDigits(notice) ?? UNKNOWN
  };
}
