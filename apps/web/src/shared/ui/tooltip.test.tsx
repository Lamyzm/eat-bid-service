import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

afterEach(cleanup);

async function openTip(variant?: 'kit') {
  const screen = render(
    <Tooltip>
      <TooltipTrigger>도움말</TooltipTrigger>
      <TooltipContent variant={variant}>11월 · 넣은 194 · 낙찰 3</TooltipContent>
    </Tooltip>
  );
  await userEvent.hover(screen.getByRole('button', { name: '도움말' }));
  await screen.findByText('11월 · 넣은 194 · 낙찰 3');
  return document.querySelector('[data-slot="tooltip-content"]');
}

describe('툴팁(tooltip)', () => {
  test('기본 꼴은 재설계 시안의 어두운 말풍선 하나다 — 글자 1 색 바탕·13/600·반경 10, 화살표 없음', async () => {
    const bubble = await openTip();
    expect(bubble?.getAttribute('data-variant')).toBe('default');
    expect(bubble?.className).toContain('bg-foreground');
    expect(bubble?.className).toContain('text-table');
    expect(bubble?.className).toContain('rounded-cta');
    expect(bubble?.querySelector('svg, [data-slot="tooltip-arrow"]')).toBeNull();
  });

  test('아직 다시 짓지 않은 화면의 부품판 흰 꼴은 그대로다', async () => {
    const bubble = await openTip('kit');
    expect(bubble?.getAttribute('data-variant')).toBe('kit');
    expect(bubble?.className).toContain('bg-panel');
    expect(bubble?.className).toContain('text-ink-2');
    expect(bubble?.className).not.toContain('bg-foreground');
  });
});
