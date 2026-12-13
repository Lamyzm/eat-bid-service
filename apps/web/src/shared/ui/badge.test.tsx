import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { Badge } from './badge';

afterEach(cleanup);

describe('부품판 표지(Badge kit)', () => {
  test('회색 표지 하나: 20 높이·반경 5·안쪽 4, 글 13/500 ink-2, 옛 칩 꼴은 남지 않는다', () => {
    const screen = render(
      <Badge variant='kit' title='넣은 기록 3건'>
        전국 값<span className='sr-only'> · 넣은 기록 3건</span>
      </Badge>
    );
    const badge = screen.getByText('전국 값');
    for (const name of [
      'h-badge',
      'rounded-badge',
      'px-badge',
      'text-table',
      'bg-press',
      'text-ink-2',
      'font-medium'
    ]) {
      expect(badge.className).toContain(name);
    }
    for (const old of ['rounded-chip', 'px-2', 'text-label', 'font-bold']) {
      expect(badge.className.split(' ')).not.toContain(old);
    }
    expect(badge.textContent).toBe('전국 값 · 넣은 기록 3건');
  });

  test('옛 갈래는 그대로 칩 꼴이다', () => {
    const screen = render(<Badge variant='secondary'>내 사업장</Badge>);
    expect(screen.getByText('내 사업장').className).toContain('rounded-chip');
  });
});
