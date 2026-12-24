import { describe, expect, test } from 'bun:test';

import {
  parsePeriod,
  periodName,
  periodOfKind,
  periodText,
  periodTitle,
  spanOf,
  stepped,
  withinToday
} from './period';

const TODAY = '2026-12';
const month = (text: string) => ({ kind: 'month', month: text }) as const;
const year = (text: string) => ({ kind: 'year', year: text }) as const;

describe('결과 화면의 기간', () => {
  test('주소 글을 읽고 그대로 되돌린다', () => {
    for (const text of ['2026-11', '2026', 'all']) {
      expect(periodText(parsePeriod(text)!)).toBe(text);
    }
  });

  test('기록이 시작되기 전이거나 꼴이 틀린 주소는 버린다', () => {
    for (const text of ['2017-11', '2016', '2026-13', '2026-1', '', '지난달'])
      expect(parsePeriod(text)).toBeNull();
    expect(parsePeriod('2017-12')).toEqual(month('2017-12'));
  });

  test('첫 해는 기록이 시작된 달부터, 올해는 이번 달까지 묻는다', () => {
    expect(spanOf(year('2017'), TODAY)).toEqual({ fromMonth: '2017-12', throughMonth: '2017-12' });
    expect(spanOf(year('2026'), '2026-05')).toEqual({
      fromMonth: '2026-01',
      throughMonth: '2026-05'
    });
    expect(spanOf({ kind: 'all' }, TODAY)).toEqual({ fromMonth: '2017-12', throughMonth: TODAY });
  });

  test('화살표는 기록이 있는 구간 밖으로 나가지 않는다', () => {
    expect(stepped(month('2026-01'), -1, TODAY)).toEqual(month('2025-12'));
    expect(stepped(month(TODAY), 1, TODAY)).toBeNull();
    expect(stepped(month('2017-12'), -1, TODAY)).toBeNull();
    expect(stepped(year('2026'), 1, TODAY)).toBeNull();
    expect(stepped({ kind: 'all' }, -1, TODAY)).toBeNull();
  });

  test('연으로 갔다가 월로 돌아오면 보던 달이 열린다', () => {
    const viewed = '2026-03';
    const wide = periodOfKind('year', month(viewed), viewed);
    expect(wide).toEqual(year('2026'));
    expect(periodOfKind('month', wide, viewed)).toEqual(month(viewed));
  });

  test('아직 오지 않은 기간은 지금으로 읽는다', () => {
    expect(withinToday(month('2027-01'), TODAY)).toEqual(month(TODAY));
    expect(withinToday(year('2030'), TODAY)).toEqual(year('2026'));
  });

  test('칸 제목과 기간 고르기의 글을 만든다', () => {
    expect([month('2026-11'), year('2026'), { kind: 'all' } as const].map(periodName)).toEqual([
      '11월',
      '2026년',
      '전체'
    ]);
    expect(periodTitle({ kind: 'all' })).toBe('2017년 12월부터');
  });
});
