import { describe, expect, test } from 'bun:test';

import { noticesRead, noticeWire, sidoRow } from '@/app/(workspace)/home/__fixtures__/national';
import {
  baseAmountText,
  itemText,
  moreNoticesRoute,
  noNewNoticeText,
  noticesTitle,
  openingDayText,
  regionName,
  schoolName,
  sidoOptions
} from './present-notices';

const TODAY = '2026-11-23';

describe('오늘 올라온 공고의 글', () => {
  test('기초금액은 원 아래를 떼고 개찰일은 오늘을 기준으로 부른다', () => {
    expect(baseAmountText(noticeWire())).toBe('4,326,580원');
    expect(openingDayText(noticeWire(), TODAY)).toBe('내일 개찰');
    expect(openingDayText(noticeWire({ opensAt: '2026-11-29T15:00:00Z' }), TODAY)).toBe(
      '30일 개찰'
    );
  });

  test('품목이 여럿이면 첫 품목과 나머지 수로 접고, 못 읽으면 품목 미표시다', () => {
    expect(itemText(noticeWire({ itemLabel: '농산물 , 수산물 , 곡류' }), null)).toBe('농산물 외 2');
    expect(itemText(noticeWire({ itemLabel: null }), null)).toBe('품목 미표시');
  });

  test('품목을 골라 보는 목록에서는 고른 품목을 앞에 쓴다', () => {
    const notice = noticeWire({ itemLabel: '농산물 , 수산물 , 육류' });
    expect(itemText(notice, '육류')).toBe('육류 외 2');
    expect(itemText(notice, '농산물')).toBe('농산물 외 2');
    expect(itemText(noticeWire({ itemLabel: '육류' }), '육류')).toBe('육류');
    expect(itemText(noticeWire({ itemLabel: null }), 'unknown')).toBe('품목 미표시');
  });

  test('목록 끝의 넣을 공고 주소는 고른 품목을 잇고, 그 화면에 없는 조건은 걸지 않는다', () => {
    const routeOf = (item: '육류' | 'unknown' | null) =>
      moreNoticesRoute(noticesRead({}, { item }).asked);
    expect(routeOf('육류')).toBe(`/work?item=${encodeURIComponent('육류')}`);
    expect([routeOf(null), routeOf('unknown')]).toEqual(['/work', '/work']);
  });

  test('못 본 값은 모른다고 쓴다', () => {
    const unseen = noticeWire({
      organization: null,
      region: { sido: null, sigungu: null },
      baseAmount: null,
      opensAt: null
    });
    expect([
      schoolName(unseen),
      regionName(unseen),
      baseAmountText(unseen),
      openingDayText(unseen, TODAY)
    ]).toEqual(['기관 이름 모름', '지역 모름', '기초금액 모름', '개찰일 모름']);
  });

  test('목록 제목은 고른 품목과 거름을 통과한 수를 말한다', () => {
    expect(noticesTitle(noticesRead({ total: 894 }))).toBe('최근 공고 894건');
    expect(noticesTitle(noticesRead({ total: 148 }, { item: '육류' }))).toBe('육류 공고 148건');
    expect(noticesTitle(noticesRead({ total: 329 }, { item: 'unknown' }))).toBe(
      '품목 미표시 공고 329건'
    );
  });

  test('지역 고르기는 새 공고가 있는 시도를 서버가 준 차례대로 낸다', () => {
    const { sido, ...unnamed } = sidoRow('99', '', 3, []);
    const read = {
      ...noticesRead(),
      bySido: {
        sidos: [
          sidoRow('41', '경기', 80, []),
          sidoRow('48', '경남', 61, []),
          { ...unnamed, sido: { ...sido, label: null } }
        ],
        unknownRegionCount: 2
      }
    };
    expect(sidoOptions(read)).toEqual([
      { id: '41', name: '경기' },
      { id: '48', name: '경남' },
      { id: '99', name: '지역 모름' }
    ]);
  });

  test('새 공고가 없는 날은 언제부터 없는지 말하고, 어제 올라왔으면 오늘만 말한다', () => {
    expect(noNewNoticeText(noticesRead({ lastNoticeDay: '2026-11-20' }))).toBe(
      '지난 금요일 뒤로 새 공고가 없어요'
    );
    expect(noNewNoticeText(noticesRead({ lastNoticeDay: '2026-11-13' }))).toBe(
      '11월 13일 뒤로 새 공고가 없어요'
    );
    for (const lastNoticeDay of ['2026-11-22', null]) {
      expect(noNewNoticeText(noticesRead({ lastNoticeDay }))).toBe('오늘은 아직 새 공고가 없어요');
    }
  });
});
