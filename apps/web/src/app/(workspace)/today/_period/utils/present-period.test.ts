import { describe, expect, test } from 'bun:test';

import { ledgerWindow, presentPeriod } from './present-period';

const empty = { unit: null, month: null, day: null, firm: null, state: null } as const;

describe('결과 화면 기간 막대', () => {
  test('장부는 오늘이 든 달까지 12달을 읽고 창 밖 달을 고르면 이번 달로 연다', () => {
    expect(ledgerWindow('2026-12-07')).toEqual({ fromMonth: '2026-01', throughMonth: '2026-12' });
    const period = presentPeriod({ ...empty, month: '2025-12' }, '2026-12-07', new Map());
    expect(period.key).toBe('2026-12');
    expect(period.next).toBeNull();
    expect(period.prev).toBe('/today?month=2026-11');
  });

  test('하루 보기의 14일 칸은 오늘에서 끝나고 그보다 앞 날을 고르면 그날에서 끝난다', () => {
    const recent = presentPeriod(
      { ...empty, unit: 'day', day: '2026-12-01' },
      '2026-12-07',
      new Map()
    );
    expect(recent.days?.at(-1)?.day).toBe('2026-12-07');
    expect(recent.days?.find((cell) => cell.selected)?.day).toBe('2026-12-01');

    const old = presentPeriod(
      { ...empty, unit: 'day', day: '2026-11-17' },
      '2026-12-07',
      new Map()
    );
    expect(old.days).toHaveLength(14);
    expect(old.days?.at(-1)?.day).toBe('2026-11-17');
    expect(old.days?.at(-1)?.selected).toBe(true);
  });
});
