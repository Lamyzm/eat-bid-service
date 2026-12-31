import { expect, test } from 'bun:test';

import { hasOtherYears } from './other-years';

test('올해만 보는 기간이고 줄도 모두 올해면 다른 해의 날짜가 서지 않는다', () => {
  expect(hasOtherYears({ fromMonth: '2026-01' }, ['2026-12-23'], '2026-12')).toBe(false);
  expect(hasOtherYears({ fromMonth: '2026-12' }, [], '2026-12')).toBe(false);
});

test('기간이 지난해까지 걸치면 다른 해의 줄이 아직 오지 않아도 선다고 본다', () => {
  expect(hasOtherYears({ fromMonth: '2025-01' }, ['2026-12-23'], '2026-12')).toBe(true);
  expect(hasOtherYears({ fromMonth: '2026-12' }, [], '2027-01')).toBe(true);
});

test('기간을 올해로 바꾼 직후 지난해 줄이 남아 있는 동안은 선다고 본다', () => {
  expect(hasOtherYears({ fromMonth: '2027-01' }, ['2026-12-23'], '2027-01')).toBe(true);
});
