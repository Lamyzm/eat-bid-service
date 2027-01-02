import { describe, expect, test } from 'bun:test';

import { notice, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { presentNext } from './present-next';

const NOW = Date.parse('2026-12-24T00:42:00Z');
const closing = (...times: (string | null)[]) =>
  times.map((closesAt, index) => notice(String(index + 1), { closesAt } as never));
const nextOf = (
  notices: ReturnType<typeof closing>,
  hasMore = false,
  hours: Parameters<typeof presentNext>[1]['hours'] = null
) => presentNext(notices, { today: TODAY, now: NOW, hasMore, hours });
/** 그날 10시에 120건, 14시에 30건이다. */
const hoursOf = (day: string) => ({
  day,
  counts: Array.from({ length: 24 }, (_, hour) => (hour === 10 ? 120 : hour === 14 ? 30 : 0))
});

describe('옆으로 밀려난 넣을 공고의 다음 마감(present-next)', () => {
  test('오늘 마감이면 남은 시간을, 그날의 시각마다 공고 수를 적는다', () => {
    const next = nextOf(
      closing(
        '2026-12-24T01:00:00Z',
        '2026-12-24T01:00:00Z',
        '2026-12-24T02:00:00Z',
        '2026-12-28T01:00:00Z'
      )
    );
    expect(next?.text).toBe('다음 마감까지 18분');
    expect(next?.times).toEqual([
      { time: '10:00', count: 2, ratio: 1 },
      { time: '11:00', count: 1, ratio: 0.5 }
    ]);
  });

  test('보는 사이 마감된 공고는 지나치고, 오늘 것이 없으면 날짜를 적는다', () => {
    expect(nextOf(closing('2026-12-24T00:30:00Z', '2026-12-28T01:00:00Z'))?.text).toBe(
      '다음 마감 28일 10:00'
    );
  });

  test('다음 쪽이 남았으면 마지막으로 읽은 시각의 수는 적지 않는다', () => {
    const next = nextOf(closing('2026-12-24T01:00:00Z', '2026-12-24T02:00:00Z'), true);
    expect(next?.times.map(({ time }) => time)).toEqual(['10:00']);
  });

  test('다음 쪽이 남았고 서버가 그날을 세었으면 시간마다의 수를 적는다', () => {
    const notices = closing('2026-12-24T01:00:00Z', '2026-12-24T01:00:00Z');
    expect(nextOf(notices, true, hoursOf(TODAY))?.times).toEqual([
      { time: '10시', count: 120, ratio: 1 },
      { time: '14시', count: 30, ratio: 0.25 }
    ]);
    // 다른 날을 센 것이면 쓰지 않는다.
    expect(nextOf(notices, true, hoursOf('2026-12-25'))?.times).toEqual([]);
    // 다 읽었으면 분까지 적는다.
    expect(nextOf(notices, false, hoursOf(TODAY))?.times.map(({ time }) => time)).toEqual([
      '10:00'
    ]);
  });

  test('마감할 공고가 없으면 적을 것이 없다', () => {
    expect(nextOf(closing(null, '2026-12-24T00:30:00Z'))).toBeNull();
  });
});
