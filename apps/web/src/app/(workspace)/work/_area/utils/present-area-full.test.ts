import { describe, expect, test } from 'bun:test';

import { BASIS, summaryOf } from '@/app/(workspace)/work/__fixtures__/notices';
import { areaFaceName } from './present-area-face';
import { areaButtons, firstSido, recentButtons, sidoViews } from './present-area-full';

describe('참가 제한 지역(present-area)', () => {
  test('접힌 이름은 고른 지역이고 함께 켜진 시도 전체는 세지 않는다', () => {
    expect(areaFaceName(summaryOf().areas)).toBe('경남 김해시');
    expect(areaFaceName(summaryOf({ area: ['101', '200'] }).areas)).toBe('김해시 외\u00a01곳');
    expect(areaFaceName(summaryOf({ area: [] }).areas)).toBe('전국');
  });

  test('시도 전체가 맨 앞이고 그다음은 공고가 많은 차례이며 켜진 것을 안다', () => {
    expect(areaButtons(summaryOf(), '15').map(({ name, count, on }) => [name, count, on])).toEqual([
      ['경남 전체', 15, true],
      ['창원시', 28, false],
      ['김해시', 22, true]
    ]);
  });

  test('시군구의 수는 시도 전체 제한 공고까지 세고, 그 전체를 뺐으면 그 지역만 센다', () => {
    const [kept, removed] = [[], ['100']].map((without) =>
      areaButtons(summaryOf({ area: ['101'], without }), '15').find(({ name }) => name === '김해시')
    );
    expect(kept?.count).toBe(22);
    expect(removed?.count).toBe(9);
  });

  test('그 지역만 적힌 공고가 없는 시군구는 시도 전체 제한 공고의 수를 보인다', () => {
    expect(areaButtons(summaryOf(), '02').map(({ name, count }) => [name, count])).toEqual([
      ['부산 전체', 6],
      ['강서구', 6]
    ]);
  });

  test('처음 보일 시도는 고른 지역의 것이고, 없으면 공고가 가장 많은 곳이다', () => {
    expect(firstSido(summaryOf({ area: ['200'] }))).toBe('02');
    expect(firstSido(summaryOf({ area: [] }))).toBe('15');
  });

  test('고른 지역이 있는 시도만 켜지고, 넣은 기록이 없으면 최근 지역 단추가 없다', () => {
    expect(sidoViews(summaryOf()).map(({ name, lit }) => [name, lit])).toEqual([
      ['경남', true],
      ['부산', false]
    ]);
    expect(recentButtons(summaryOf({}, { ...BASIS, recent: [] }))).toEqual([]);
  });
});
