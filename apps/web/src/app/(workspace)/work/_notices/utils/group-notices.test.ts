import { expect, test } from 'bun:test';

import { notice, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { groupNotices } from './group-notices';

test('묶음의 건수는 읽은 줄 수가 아니라 서버가 센 수다', () => {
  const groups = groupNotices(
    [notice('1'), notice('2'), notice('3', { closesAt: '2026-12-28T01:00:00Z' })],
    TODAY,
    (day) => (day === TODAY ? 74 : null)
  );
  expect(groups.map(({ title, count, lines }) => [title, count, lines.length])).toEqual([
    ['오늘 마감', 74, 2],
    ['28일 월요일 마감', null, 1]
  ]);
});
