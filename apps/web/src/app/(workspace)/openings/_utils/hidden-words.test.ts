import { describe, expect, test } from 'bun:test';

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
});
