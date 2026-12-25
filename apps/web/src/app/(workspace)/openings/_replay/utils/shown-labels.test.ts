import { expect, test } from 'bun:test';

import type { Label } from './label-parts';
import { behindText } from './shown-labels';

const LABEL: Label = {
  key: 'award',
  tone: 'award',
  x: 100,
  y: 100,
  width: 80,
  height: 22,
  lines: [
    { text: '해들푸드', value: null, font: '', valueFont: '', valueAt: 0, width: 80, height: 22 }
  ],
  alignRight: false,
  from: { x: 90, y: 111, radius: 8 }
};

test('이름표의 글에 닿는 점은 글이 나타난 만큼 거두고, 떨어진 점은 그대로 둔다', () => {
  const behind = behindText({ labels: [{ label: LABEL, alpha: 0.4 }], gap: null }, 1);
  expect(behind({ x: 140, y: 111, radius: 4 })).toBe(0.4);
  expect(behind({ x: 183, y: 111, radius: 4 })).toBe(0.4);
  expect(behind({ x: 190, y: 111, radius: 4 })).toBe(0);
  expect(behind({ x: 140, y: 130, radius: 4 })).toBe(0);
});
