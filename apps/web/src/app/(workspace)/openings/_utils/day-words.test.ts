import { describe, expect, test } from 'bun:test';

import { collectedText } from './collected-text';
import type { DayView } from './day-view';
import { hiddenText } from './hidden-words';

const view = (counts: Readonly<Partial<Record<'scheduled' | 'failed', number>>>): DayView => {
  const hidden = Object.entries(counts).map(([kind, count]) => ({
    kind,
    items: Array.from({ length: count })
  }));
  return {
    hidden,
    hiddenCount: hidden.reduce((sum, { items }) => sum + items.length, 0)
  } as unknown as DayView;
};

describe('그림 위의 한마디', () => {
  test('개찰 전인 공고가 있으면 그 수를, 없으면 그림에 없는 공고 수를 말한다', () => {
    expect(hiddenText(view({ scheduled: 23, failed: 2 }))).toBe('개찰 전 23건');
    expect(hiddenText(view({ failed: 2 }))).toBe('그림에 없는 2건');
    expect(hiddenText(view({}))).toBeNull();
  });

  test('마지막 수집은 오늘을 볼 때, 오늘 수집한 시각만 쓴다', () => {
    const today = '2026-11-23';
    expect(collectedText('2026-11-23T01:30:00Z', { day: today, today })).toBe('마지막 수집 10:30');
    expect(collectedText('2026-11-23T01:30:00Z', { day: '2026-11-20', today })).toBeNull();
    expect(collectedText('2026-11-22T09:00:00Z', { day: today, today })).toBeNull();
    expect(collectedText(null, { day: today, today })).toBeNull();
  });
});
