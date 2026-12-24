import { expect, test } from 'bun:test';

import { isWeekend } from './day-list';

test('토요일과 일요일만 주말이다', () => {
  expect(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map(isWeekend)).toEqual([
    false,
    true,
    true,
    false
  ]);
});
