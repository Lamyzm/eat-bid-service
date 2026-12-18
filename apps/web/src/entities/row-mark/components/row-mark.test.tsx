import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { RowMark } from './row-mark';

afterEach(cleanup);

describe('줄 앞 모양(row-mark)', () => {
  test('16px 그림은 숨기고 상태 이름을 숨은 낱말로 읽는다', () => {
    const screen = render(<RowMark kind='roster-waiting' />);
    const svg = screen.container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('width')).toBe('16');
    expect(screen.getByText('명단 나오기 전').className).toContain('sr-only');
  });

  test('파랑을 쓰지 않는다: 하한미달만 빨강 표시색이고 나머지는 회색·검정이다', () => {
    const screen = render(
      <>
        <RowMark kind='under-floor' />
        <RowMark kind='my-win' />
        <RowMark kind='value-ready' />
      </>
    );
    const html = screen.container.innerHTML;
    expect(html).not.toMatch(/brand/);
    expect(html).toContain('fill-danger-mark');
    expect(html).toContain('fill-ink-1');
  });
});
