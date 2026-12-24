/** @module 책임: 목록 줄을 표의 한 줄 글로 옮기고 마감일마다 묶는다. 관측하지 못한 칸은 `모름`이고, 품목이 적히지 않은 공고는 공고 제목을 보인다. */
import type { OpenAuction } from '@/api/auctions';
import { groupDigits } from '@/shared/lib/number-format';

import { areaFullName, areaOf } from '@/app/(workspace)/work/_utils/areas';
import { dayName, kstDayOf, timeText } from '@/app/(workspace)/work/_utils/day-text';

export interface NoticeLine {
  readonly id: string;
  readonly day: string | null;
  readonly time: string;
  readonly school: string;
  readonly subject: string;
  readonly areas: string;
  readonly change: '재공고' | '변경' | null;
  readonly floorRate: string;
  readonly baseAmount: string;
}

export interface NoticeGroup {
  readonly key: string;
  readonly title: string;
  readonly count: number | null;
  readonly lines: readonly NoticeLine[];
}

export const UNKNOWN = '모름';
const REBID = '003';
const AMENDED = '001';

export function schoolOf(notice: OpenAuction): string {
  return notice.organization?.label ?? '기관 모름';
}

/** `육류 , 가금류` 같은 원천 띄어쓰기를 고른다. */
export function itemsOf(notice: OpenAuction): string | null {
  return notice.itemLabel === null
    ? null
    : notice.itemLabel
        .split(',')
        .map((item) => item.trim())
        .join(', ');
}

export function areaNames(notice: OpenAuction): readonly string[] | null {
  return notice.eligibilityAreas?.map((area) => areaFullName(areaOf(area))) ?? null;
}

/** 하한율은 소수 끝의 0을 뗀다: `90.0000` → `90%`. */
export function floorRateText(notice: OpenAuction): string {
  const value = notice.floorRate?.value;
  return value === undefined ? UNKNOWN : `${value.replace(/\.?0+$/, '')}%`;
}

export function wonDigits(notice: OpenAuction): string | null {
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
  return names.length === 1 ? first : `${first} 외 ${names.length - 1}`;
}

export function presentNotice(notice: OpenAuction): NoticeLine {
  return {
    id: notice.auctionAttemptId,
    day: notice.closesAt === null ? null : kstDayOf(notice.closesAt),
    time: notice.closesAt === null ? UNKNOWN : timeText(notice.closesAt),
    school: schoolOf(notice),
    subject: itemsOf(notice) ?? notice.title ?? '품목 미표시',
    areas: areasText(notice),
    change: changeOf(notice),
    floorRate: floorRateText(notice),
    baseAmount: wonDigits(notice) ?? UNKNOWN
  };
}

/**
 * 마감일마다 묶는다. 건수는 읽은 줄이 아니라 서버가 센 그날의 수다 — 100건씩 이어 읽어 줄 수는 스크롤에 따라 달라진다. 서버 수를 모르면(날짜 막대는 62일까지만
 * 온다) 적지 않는다.
 */
export function groupNotices(
  notices: readonly OpenAuction[],
  today: string,
  countOn: (day: string) => number | null
): readonly NoticeGroup[] {
  const groups = new Map<string, NoticeLine[]>();
  for (const notice of notices) {
    const line = presentNotice(notice);
    const key = line.day ?? '';
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups].map(([day, lines]) => ({
    key: day,
    title: day === '' ? '마감 시각 모름' : `${dayName(day, today)} 마감`,
    count: day === '' ? null : countOn(day),
    lines
  }));
}
