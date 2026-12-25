import { describe, expect, test } from 'bun:test';

import { SIDO } from '../__fixtures__/opening-day';
import type { AreaChoice } from './area-rules';
import { areaCounts, chooseDay, type DatesView } from './day-choice';
import type { DayWho } from './day-view';

const date = (day: string, counts: Readonly<Record<string, number>>, awardedCount = 20) => {
  const bySido = Object.entries(counts).map(([sidoCodeValueId, count]) => ({
    sidoCodeValueId,
    count
  }));
  return { day, awardedCount, bySido, total: bySido.reduce((sum, { count }) => sum + count, 0) };
};

const DATES: DatesView = {
  from: '2025-11-24',
  days: [
    date('2026-11-20', { [SIDO.gyeongnam]: 10, [SIDO.busan]: 40 }),
    date('2026-11-23', { [SIDO.gyeongnam]: 100, [SIDO.busan]: 300 })
  ],
  sidos: [
    { id: SIDO.busan, name: '부산' },
    { id: SIDO.gyeongnam, name: '경남' }
  ]
};
const MY_DAYS = [date('2026-11-20', { [SIDO.gyeongnam]: 3 })];
const TODAY = '2026-11-23';

const choose = (
  day: string,
  search: { area?: AreaChoice; near?: string | null; who?: DayWho } = {},
  over: Partial<Parameters<typeof chooseDay>[1]> = {}
) =>
  chooseDay(
    { area: null, near: null, who: 'all', ...search },
    {
      day,
      today: TODAY,
      dates: DATES,
      myDays: MY_DAYS,
      basis: { days: DATES.days, myDays: MY_DAYS },
      ...over
    }
  );

describe('볼 지역과 옆 날', () => {
  test('공고가 많은 날은 내 시도로 열고 그 시도의 본문만 받는다', () => {
    expect(choose(TODAY)).toEqual({
      day: TODAY,
      sido: SIDO.gyeongnam,
      homeSido: SIDO.gyeongnam,
      readSido: SIDO.gyeongnam,
      previousDay: '2026-11-20',
      nextDay: null
    });
  });

  test('보통 날은 전국으로 열고 전국 본문을 받는다', () => {
    expect(choose('2026-11-20')).toMatchObject({ sido: null, readSido: null, nextDay: TODAY });
  });

  test('공고를 여는 링크는 많은 날이면 그 공고의 시도로, 보통 날이면 전국으로 연다', () => {
    const near = { near: SIDO.busan };
    expect(choose(TODAY, near)).toMatchObject({ sido: SIDO.busan, homeSido: SIDO.gyeongnam });
    expect(choose('2026-11-20', near).sido).toBeNull();
    expect(choose(TODAY, { ...near, area: 'all' }).sido).toBeNull();
  });

  test('목록에 없는 지역 id는 고르지 않은 것으로 본다', () => {
    expect(choose('2026-11-20', { area: '777' }).sido).toBeNull();
    expect(choose(TODAY, { near: '777' }).sido).toBe(SIDO.gyeongnam);
  });

  test('내 공고를 볼 때 화살표는 내가 넣은 날로만 간다', () => {
    expect(choose('2026-11-20', { who: 'mine' }).nextDay).toBeNull();
  });

  test('보는 동안 부산에 낸 값이 새로 들어와도 고르지 않은 지역은 그대로다', () => {
    const later = [...MY_DAYS, date(TODAY, { [SIDO.busan]: 9 })];
    expect(choose(TODAY, {}, { myDays: later }).sido).toBe(SIDO.gyeongnam);
    expect(
      choose(TODAY, {}, { myDays: later, basis: { days: DATES.days, myDays: later } }).sido
    ).toBe(SIDO.busan);
  });

  test('개찰일이 하나도 없으면 고를 지역도 옆 날도 없다', () => {
    const none = { dates: { ...DATES, days: [] }, myDays: [], basis: { days: [], myDays: [] } };
    expect(choose(TODAY, {}, none)).toMatchObject({
      sido: null,
      homeSido: null,
      previousDay: null
    });
  });
});

test('지역 건수는 그날 공고가 없는 시도도 0으로 함께 준다', () => {
  expect(areaCounts(DATES.sidos, [{ sidoCodeValueId: SIDO.busan, count: 7 }])).toEqual([
    { id: SIDO.busan, name: '부산', count: 7 },
    { id: SIDO.gyeongnam, name: '경남', count: 0 }
  ]);
});
