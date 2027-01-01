import { describe, expect, test } from 'bun:test';

import { cardMode } from './card-mode';

const inWindow = (width: number, height: number) => (query: string) => {
  const least = (side: string) => Number(query.match(`min-${side}: (\\d+)px`)?.[1] ?? 0);
  return width >= least('width') && height >= least('height');
};
const modes = (width: number, height: number) =>
  [1, 3, 10, 14].map((firms) => cardMode(inWindow(width, height), firms));

describe('고른 공고 카드의 아래 자리(card-mode)', () => {
  test('노트북에서는 세 곳까지 지난 기록이 줄 아래에 서고 그보다 많으면 탭이다', () => {
    expect(modes(1366, 768)).toEqual(['tabs', 'below', 'tabs', 'tabs']);
  });

  test('넓은 창에서는 지난 낙찰과 자주 넣는 업체가 줄 아래에 나란히 서고, 줄이 많아 높이가 모자라면 탭이다', () => {
    expect(modes(1920, 1080)).toEqual(['both', 'both', 'both', 'tabs']);
    expect(modes(2560, 1440)).toEqual(['both', 'both', 'both', 'both']);
  });

  test('높기만 하고 좁은 창에서는 나란히 세우지 않는다', () => {
    expect(modes(1200, 1600)).toEqual(['tabs', 'below', 'below', 'below']);
  });
});
