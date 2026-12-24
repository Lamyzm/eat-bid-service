import { describe, expect, test } from 'bun:test';

import { homeResponse } from '../__fixtures__/home';
import { isBehind } from './intake-mark';
import { homeBuilt, refreshMark } from './refresh-mark';

const marks = (
  roundSummaryBuildId: string | null,
  asOf = '2026-11-23T03:00:00Z',
  resultsThrough: string | null = null
) => ({ asOf, visible: { roundSummaryBuildId, resultsThrough } });
const home = (roundSummaryBuildId: string | null, resultsThrough: string | null = null) => {
  const { basis, ...response } = homeResponse();
  const collected = { resultsThrough, publicationsAfterBuild: 0 };
  return { ...response, basis: { ...basis, roundSummaryBuildId, collected } };
};

describe('홈을 다시 읽을 때', () => {
  test('홈이 센 것보다 새 build가 보이면 다시 읽고, 같거나 앞선 build면 그대로 둔다', () => {
    expect(refreshMark(home('99'), marks('100'))).not.toBeNull();
    expect(refreshMark(home('100'), marks('100'))).toBeNull();
    expect(refreshMark(home('100'), marks('99'))).toBeNull();
    expect(refreshMark(home(null), marks('1'))).not.toBeNull();
    expect(refreshMark(home(null), marks(null))).toBeNull();
  });

  test('build가 같아도 홈이 담은 것보다 나중에 수집한 결과가 있으면 다시 읽고, 시각을 모르면 그대로 둔다', () => {
    const at = (resultsThrough: string | null) => marks('100', undefined, resultsThrough);
    const counted = home('100', '2026-11-23T02:50:00Z');
    expect(refreshMark(counted, at('2026-11-23T02:55:00Z'))).not.toBeNull();
    expect(refreshMark(counted, at('2026-11-23T02:50:00Z'))).toBeNull();
    expect(refreshMark(counted, at('2026-11-23T02:45:00Z'))).toBeNull();
    expect(refreshMark(counted, at(null))).toBeNull();
    expect(refreshMark(home('100'), at('2026-11-23T02:55:00Z'))).toBeNull();
    expect(refreshMark(counted, at('2026-11-23T02:55:00Z'))).not.toBe(
      refreshMark(counted, at('2026-11-23T03:00:00Z'))
    );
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

  // 뒤처졌다고 보는 동안에는 앞 표지에서 못 읽은 갈래도 함께 쓴다(`use-unread-lanes.ts`). 홈을 다시 읽지 않으면 `–`가 풀리지 않는다.
  // build 번호는 늘기만 하므로 표지의 번호가 홈보다 작은 경우는 보지 않는다.
  test('건수가 표지보다 뒤처졌다고 보는 때에는 홈도 빠짐없이 다시 읽는다', () => {
    const lane = { state: 'fresh', lastPublishedAt: null, runningSince: null } as const;
    const times = ['2026-11-23T02:50:00Z', '2026-11-23T02:55:00Z', null];
    const behind = [null, '99', '100'].flatMap((counted) =>
      times.flatMap((countedThrough) =>
        times.flatMap((through) =>
          ['2026-11-23T03:00:00Z', '2026-11-23T15:00:00Z'].flatMap((asOf) => {
            const read = home(counted, countedThrough);
            const { visible } = marks('100', asOf, through);
            const status = {
              asOf,
              notices: lane,
              results: lane,
              visible: { ...visible, openAuctionBuildId: '41' }
            };
            return isBehind(homeBuilt(read), status) ? [refreshMark(read, status)] : [];
          })
        )
      )
    );
    expect(behind.length).toBeGreaterThan(20);
    expect(behind).not.toContain(null);
  });
});
