import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { SETTLE_EASING } from './settle-curve';

test('JS로 그리는 움직임과 CSS로 그리는 움직임이 같은 곡선을 쓴다', () => {
  const css = readFileSync(path.join(import.meta.dir, '../../styles/tokens/motion.css'), 'utf8');
  expect(css).toContain(`--motion-easing-settle: ${SETTLE_EASING};`);
});
