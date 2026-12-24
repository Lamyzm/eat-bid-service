import { describe, expect, test } from 'bun:test';

import { homeResponse } from '../__fixtures__/home';
import { refreshMark } from './refresh-mark';

const marks = (roundSummaryBuildId: string | null, asOf = '2026-11-23T03:00:00Z') => ({
  asOf,
  visible: { roundSummaryBuildId }
});
const home = (roundSummaryBuildId: string | null) => {
  const { basis, ...response } = homeResponse();
  return { ...response, basis: { ...basis, roundSummaryBuildId } };
};

describe('홈을 다시 읽을 때', () => {
  test('홈이 센 것보다 새 build가 보이면 다시 읽고, 같거나 앞선 build면 그대로 둔다', () => {
    expect(refreshMark(home('99'), marks('100'))).not.toBeNull();
    expect(refreshMark(home('100'), marks('100'))).toBeNull();
    expect(refreshMark(home('100'), marks('99'))).toBeNull();
    expect(refreshMark(home(null), marks('1'))).not.toBeNull();
    expect(refreshMark(home(null), marks(null))).toBeNull();
  });

  test('build가 같아도 한국 시각으로 날이 바뀌면 다시 읽는다', () => {
    expect(refreshMark(home('100'), marks('100', '2026-11-23T14:59:59Z'))).toBeNull();
    expect(refreshMark(home('100'), marks('100', '2026-11-23T15:00:00Z'))).not.toBeNull();
  });

  test('같은 까닭은 같은 이름이라 한 번만 읽는다', () => {
    const later = marks('101', '2026-11-23T04:00:00Z');
    expect(refreshMark(home('100'), marks('101'))).toBe(refreshMark(home('100'), later));
    expect(refreshMark(home('100'), marks('102'))).not.toBe(refreshMark(home('100'), later));
  });
});
