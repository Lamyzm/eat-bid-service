import { describe, expect, test } from 'bun:test';

import { notice, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { firstNotices, groupNotices } from './group-notices';

describe('마감으로 묶은 목록(group-notices)', () => {
  test('묶음의 건수는 읽은 줄 수가 아니라 서버가 센 수다', () => {
    const groups = groupNotices(
      [notice('1'), notice('2'), notice('3', { closesAt: '2026-12-28T01:00:00Z' })],
      TODAY,
      (day) => (day === TODAY ? 74 : null)
    );
    expect(groups.map(({ title, count }) => [title, count])).toEqual([
      ['오늘 마감', 74],
      ['28일 월요일 마감', null]
    ]);
  });

  test('같은 날은 마감 시각으로 다시 묶고, 오늘의 시각만 남은 시간을 센다', () => {
    const late = '2026-12-24T02:00:00Z';
    const groups = groupNotices(
      [
        notice('1'),
        notice('2'),
        notice('3', { closesAt: late }),
        notice('4', { closesAt: '2026-12-28T01:00:00Z' })
      ],
      TODAY,
      () => null
    );
    expect(
      groups.map(({ times }) =>
        times.map(({ time, closesAt, lines }) => [time, closesAt, lines.map(({ id }) => id)])
      )
    ).toEqual([
      [
        ['10:00', '2026-12-24T01:00:00Z', ['1', '2']],
        ['11:00', late, ['3']]
      ],
      [['10:00', null, ['4']]]
    ]);
  });

  test('앞의 몇 건만 남겨도 묶음의 이름과 수는 그대로이고, 빈 묶음은 남기지 않는다', () => {
    const groups = groupNotices(
      [
        notice('1'),
        notice('2'),
        notice('3', { closesAt: '2026-12-24T02:00:00Z' }),
        notice('4', { closesAt: '2026-12-28T01:00:00Z' })
      ],
      TODAY,
      () => 74
    );
    const drawn = (limit: number) =>
      firstNotices(groups, limit).map(({ title, count, times }) => [
        title,
        count,
        times.map(({ time, lines }) => `${time} ${lines.length}`)
      ]);
    expect(drawn(1)).toEqual([['오늘 마감', 74, ['10:00 1']]]);
    expect(drawn(3)).toEqual([['오늘 마감', 74, ['10:00 2', '11:00 1']]]);
    expect(firstNotices(groups, Infinity)).toEqual(groups);
  });

  test('마감 시각을 모르는 공고는 건수를 말하지 않는 묶음에 남는다', () => {
    const [group] = groupNotices([notice('1', { closesAt: null })], TODAY, () => 3);
    expect(group).toMatchObject({ title: '마감 시각 모름', count: null });
    expect(group?.times[0]).toMatchObject({ time: '모름', closesAt: null });
  });
});
