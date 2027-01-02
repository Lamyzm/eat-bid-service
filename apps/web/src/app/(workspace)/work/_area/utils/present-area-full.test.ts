import { describe, expect, test } from 'bun:test';

import { AREAS, BASIS, FACETS, summaryOf } from '@/app/(workspace)/work/__fixtures__/notices';
import { areaOf } from '@/entities/open-notice/utils/areas';
import { firstSido, sidoBoard, sidoViews, unknownArea } from './present-area-full';

const boardOf = (summary: ReturnType<typeof summaryOf>, sidoCode = '15') =>
  sidoBoard(summary, sidoCode, []);
const namedSeats = (board: ReturnType<typeof boardOf>) =>
  board.seats.flatMap(({ button }) =>
    button === null ? [] : [[button.name, button.count, button.on]]
  );

describe('펼친 참가 제한 지역(present-area-full)', () => {
  test('시도 전체는 단추 하나로 서고 시군구는 타일에 건수와 켜짐을 적는다', () => {
    const board = boardOf(summaryOf());
    expect(board.name).toBe('경남');
    expect(board.whole).toMatchObject({ name: '경남 전체', count: 15, on: true });
    expect(namedSeats(board)).toEqual([
      ['김해시', 22, true],
      ['창원시', 28, false]
    ]);
  });

  test('이름을 아직 모르는 시군구도 자리를 지킨다', () => {
    const { seats, columns } = boardOf(summaryOf());
    const waiting = seats.filter(({ button }) => button === null);
    expect(waiting.length).toBeGreaterThan(10);
    expect(seats.every(({ seat }) => seat.column <= columns)).toBe(true);
  });

  test('시군구의 수는 시도 전체 제한 공고까지 세고, 그 전체를 뺐으면 그 지역만 센다', () => {
    const countOf = (without: string[]) =>
      namedSeats(boardOf(summaryOf({ area: ['101'], without }))).find(
        ([name]) => name === '김해시'
      )?.[1];
    expect(countOf([])).toBe(22);
    expect(countOf(['100'])).toBe(9);
  });

  test('뺐던 시도 전체라도 최근 넣은 지역이라 켜져 있으면 시군구의 수에 센다', () => {
    const basis = { ...BASIS, recent: [AREAS.gyeongnam, AREAS.gimhae].map(areaOf) };
    const board = boardOf(summaryOf({ area: null, without: ['100'] }, basis));
    expect(board.whole?.on).toBe(true);
    expect(namedSeats(board)).toContainEqual(['창원시', 28, false]);
    expect(board.note).toBe('시군구마다 ‘경남 전체’ 공고 15건을 함께 셌어요');
  });

  test('건수 설명은 시도 전체를 뺐는지에 따라 바뀌고, 시도 전체 제한을 모르면 말하지 않는다', () => {
    expect(boardOf(summaryOf({ area: ['101'] })).note).toBe(
      '시군구마다 ‘경남 전체’ 공고 15건을 함께 셌어요'
    );
    expect(boardOf(summaryOf({ area: ['101'], without: ['100'] })).note).toBe(
      '‘경남 전체’ 공고 15건은 빼고 셌어요'
    );
    const catalog = [AREAS.gimhae].map(areaOf);
    expect(boardOf(summaryOf({}, { ...BASIS, catalog })).note).toBeNull();
  });

  test('그 지역만 적힌 공고가 없는 시군구는 시도 전체 제한 공고의 수를 보인다', () => {
    const board = boardOf(summaryOf(), '02');
    expect(board.whole).toMatchObject({ name: '부산 전체', count: 6 });
    expect(namedSeats(board)).toEqual([['강서구', 6, false]]);
  });

  test('처음 보일 시도는 고른 지역의 것이고, 없으면 공고가 가장 많은 곳이다', () => {
    expect(firstSido(summaryOf({ area: ['200'] }))).toBe('02');
    expect(firstSido(summaryOf({ area: [] }))).toBe('15');
  });

  test('고른 지역이 있는 시도만 켜진다', () => {
    expect(sidoViews(summaryOf()).map(({ name, lit }) => [name, lit])).toEqual([
      ['경남', true],
      ['부산', false]
    ]);
  });

  test('참가제한지역을 모르는 공고는 지역으로 거르는 동안에만 고를 수 있다', () => {
    expect(unknownArea(summaryOf())).toEqual({ count: 5, on: false });
    expect(unknownArea(summaryOf({ areaUnknown: true }))).toEqual({ count: 5, on: true });
    expect(unknownArea(summaryOf({ area: [] }))).toBeNull();
    const none = { ...summaryOf(), facets: { ...FACETS, eligibilityUnobserved: 0 } };
    expect(unknownArea(none)).toBeNull();
  });
});
