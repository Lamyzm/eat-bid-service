import { describe, expect, test } from 'bun:test';

import { summaryOf } from '@/app/(workspace)/work/__fixtures__/notices';
import { areaFaceName, areaPicture } from './present-area-face';

const pictureOf = (search: Parameters<typeof summaryOf>[0]) => areaPicture(summaryOf(search));

describe('접힌 참가 제한 지역(present-area-face)', () => {
  test('접힌 이름은 고른 지역이고 함께 켜진 시도 전체는 세지 않는다', () => {
    expect(areaFaceName(summaryOf().areas)).toBe('경남 김해시');
    expect(areaFaceName(summaryOf({ area: ['101', '200'] }).areas)).toBe('김해시 외\u00a01곳');
    expect(areaFaceName(summaryOf({ area: [] }).areas)).toBe('전국');
  });

  test('한 시도 안에서 골랐으면 그 시도의 타일에 고른 시군구를 골라서 남는 공고 수만 적는다', () => {
    const picture = pictureOf({ area: ['101', '102'] });
    if (picture.kind !== 'sido') throw new Error('시도 타일이어야 한다');
    expect(picture.isWhole).toBe(true);
    expect(
      picture.seats.filter(({ count }) => count !== null).map(({ code, count }) => [code, count])
    ).toEqual([
      ['15001', 22],
      ['15002', 28]
    ]);
  });

  test('여러 시도를 골랐거나 고르지 않았으면 전국 지도다', () => {
    expect(pictureOf({ area: ['101', '200'] }).kind).toBe('nation');
    expect(pictureOf({ area: [] }).kind).toBe('nation');
  });
});
