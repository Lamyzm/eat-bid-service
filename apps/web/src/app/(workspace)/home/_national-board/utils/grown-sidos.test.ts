import { expect, test } from 'bun:test';

import { grownSidos } from './grown-sidos';

const at = (counts: Record<string, number>) =>
  Object.entries(counts).map(([id, count]) => ({ id, count }));

test('앞 그림보다 건수가 늘어난 시도만 고른다', () => {
  expect([
    ...grownSidos(at({ 서울: 3, 경남: 0, 부산: 5 }), at({ 서울: 4, 경남: 2, 부산: 5 }))
  ]).toEqual(['서울', '경남']);
});

test('건수가 줄어든 시도는 새로 들어온 곳이 아니다', () => {
  expect(grownSidos(at({ 서울: 3 }), at({ 서울: 0 })).size).toBe(0);
});

test('앞 그림에 없던 시도는 소식이 있을 때만 새로 들어온 곳이다', () => {
  expect([...grownSidos([], at({ 서울: 1, 경남: 0 }))]).toEqual(['서울']);
});
