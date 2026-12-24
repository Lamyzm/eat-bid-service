import { describe, expect, test } from 'bun:test';

import { noticeWire, regionWire, resultWire } from '@/app/(workspace)/home/__fixtures__/national';

import {
  awardedText,
  baseAmountText,
  closingText,
  entrantsText,
  firstRowsOf,
  groupKey,
  groupsToFill,
  pastOpeningText,
  rowRegion
} from './present-feed';

const TODAY = '2026-11-23';
const groupsOf = (...counts: readonly number[]) => counts.map((count) => ({ count }));

describe('묶음', () => {
  test('같은 시각의 새 공고와 결과는 다른 묶음이다', () => {
    const arrivedAt = '2026-11-23T01:40:00Z';
    expect(groupKey({ kind: 'notices', arrivedAt })).not.toBe(
      groupKey({ kind: 'results', arrivedAt })
    );
  });

  test('하나만 남으면 더 보기 대신 그 줄까지 보인다', () => {
    expect(firstRowsOf(3)).toEqual({ low: 3, tall: 3 });
    expect(firstRowsOf(5)).toEqual({ low: 5, tall: 5 });
    expect(firstRowsOf(6)).toEqual({ low: 4, tall: 6 });
    expect(firstRowsOf(7)).toEqual({ low: 4, tall: 7 });
    expect(firstRowsOf(40)).toEqual({ low: 4, tall: 6 });
  });

  test('줄 수가 찰 때까지의 묶음을 세고, 한 건짜리 묶음이 이어지면 그만큼 더 센다', () => {
    expect(groupsToFill(groupsOf(40, 40, 40, 40), 16)).toBe(3);
    expect(groupsToFill(groupsOf(...Array<number>(30).fill(1)), 16)).toBe(16);
    expect(groupsToFill(groupsOf(4, 4, 4, 4, 4), 16)).toBe(4);
  });

  test('모두 합쳐도 줄 수가 모자라면 전부를 센다', () => {
    expect(groupsToFill([], 16)).toBe(0);
    expect(groupsToFill(groupsOf(3, 2), 16)).toBe(2);
    expect(groupsToFill(groupsOf(40, 40), Number.POSITIVE_INFINITY)).toBe(2);
  });
});

describe('한 줄의 지역', () => {
  const gimhae = regionWire('경남', '김해시');

  test('이미 고른 만큼은 되풀이하지 않는다', () => {
    expect(rowRegion(gimhae, { sido: null, sigungus: [] })).toBe('경남 김해시');
    expect(rowRegion(gimhae, { sido: '9015', sigungus: [] })).toBe('김해시');
    expect(rowRegion(gimhae, { sido: '9015', sigungus: ['80653', '80714'] })).toBe('김해시');
    expect(rowRegion(gimhae, { sido: '9015', sigungus: ['80653'] })).toBeNull();
  });

  test('읽지 못한 지역은 아는 만큼만 쓰고, 세종은 한 번만 부른다', () => {
    const whole = { sido: null, sigungus: [] };
    expect(rowRegion(regionWire('경남', null), whole)).toBe('경남');
    expect(rowRegion({ sido: null, sigungu: null }, whole)).toBe('지역 미표시');
    expect(rowRegion(regionWire('세종', '세종시'), whole)).toBe('세종시');
  });
});

const closing = (closesAt: string, today = TODAY) => closingText(noticeWire({ closesAt }), today);
const opening = (openedAt: string | null, listedDay = TODAY) =>
  pastOpeningText(resultWire({ openedAt }), listedDay);

describe('한 줄의 값', () => {
  test('기초금액은 원까지, 낙찰값은 소수 셋째 자리까지 쓴다', () => {
    expect(baseAmountText(noticeWire())).toBe('4,326,580원');
    expect(awardedText(resultWire())).toBe('88.127%');
    expect(entrantsText(resultWire())).toBe('167곳 참여');
  });

  test('마감은 오늘과 내일을 말로, 그 뒤는 날짜로 쓰고 다음 달이면 달도 쓴다', () => {
    expect(closing('2026-11-23T05:00:00Z')).toBe('오늘 14:00 마감');
    expect(closing('2026-11-24T01:00:00Z')).toBe('내일 10:00 마감');
    expect(closing('2026-11-28T01:00:00Z')).toBe('28일 10:00 마감');
    expect(closing('2026-12-05T01:00:00Z')).toBe('12월 5일 10:00 마감');
    expect(closing('2026-12-01T01:00:00Z', '2026-11-30')).toBe('내일 10:00 마감');
  });

  test('목록의 날보다 앞서 개찰한 결과에만 개찰일을 붙인다', () => {
    expect(opening('2026-11-22T08:00:00Z')).toBe('11월 22일 개찰');
    expect(opening('2026-11-23T01:00:00Z')).toBeNull();
    expect(opening('2026-11-20T08:00:00Z', '2026-11-20')).toBeNull();
    expect(opening('2026-11-19T08:00:00Z', '2026-11-20')).toBe('11월 19일 개찰');
    expect(opening(null)).toBeNull();
  });

  test('원천이 비운 값은 지어내지 않는다', () => {
    expect(baseAmountText(noticeWire({ baseAmount: null }))).toBe('기초금액 모름');
    expect(closingText(noticeWire({ closesAt: null }), TODAY)).toBe('마감 시각 모름');
    expect(awardedText(resultWire({ awardedBidRate: null }))).toBe('낙찰률 모름');
    expect(entrantsText(resultWire({ listCount: null }))).toBeNull();
  });
});
