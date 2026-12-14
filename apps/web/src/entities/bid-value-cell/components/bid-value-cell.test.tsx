import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { LONG_NAME_CELLS } from '../__fixtures__/long-business-names';
import { presentBidValue } from '../utils/present-bid-value';
import { BidValueCell } from './bid-value-cell';
import { NotReceivingCount } from './not-receiving-count';

afterEach(cleanup);

const view = (index: number) => {
  const entry = LONG_NAME_CELLS[index];
  if (entry === undefined) throw new Error('표본 없음');
  return { name: entry.name, cell: presentBidValue(entry.cell) };
};

describe('값 칸(bid-value-cell)', () => {
  test('줄 값 칸은 사업장 이름 뒤에 파랑 값과 %를 둔다', () => {
    const { name, cell } = view(0);
    const screen = render(<BidValueCell cell={cell} name={name} />);
    expect(screen.container.textContent).toBe(`${name}90.113%`);
    expect(screen.getByText('90.113%').className).toContain('text-brand-strong');
  });

  test('전국 값 표지의 까닭은 줄에서 숨은 글로 읽힌다', () => {
    const screen = render(<BidValueCell cell={view(2).cell} />);
    expect(screen.getByText('전국 값')).toBeDefined();
    expect(screen.getByText('(넣은 기록 3건)', { exact: false }).className).toContain('sr-only');
  });

  test('큰 값 칸은 전국 값 까닭을 표지 곁 글로 펼친다', () => {
    const screen = render(<BidValueCell cell={view(3).cell} size='hero' />);
    expect(screen.container.textContent).toContain('90.044');
    expect(screen.container.textContent).toContain('이 품목 첫 공고');
    expect(screen.container.querySelector('.sr-only')).toBeNull();
  });

  test('큰 값 칸의 88% 공고는 `–`만 보이고 까닭은 숨은 글이다', () => {
    const screen = render(
      <BidValueCell cell={presentBidValue({ state: 'not-offered' })} size='hero' />
    );
    expect(screen.getByText('–').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('이 공고는 값을 드리지 않아요').className).toContain('sr-only');
  });

  test('88% 공고처럼 값을 내지 않는 칸은 `–` 하나에 글을 보이지 않는다', () => {
    const screen = render(<BidValueCell cell={presentBidValue({ state: 'not-offered' })} />);
    expect(screen.getByText('–').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('이 공고는 값을 드리지 않아요').className).toContain('sr-only');
  });

  test('값 안 받는 곳은 `–`이고 까닭은 숨은 글이다', () => {
    const screen = render(<BidValueCell cell={view(8).cell} name={view(8).name} />);
    expect(screen.getByText('–')).toBeDefined();
    expect(screen.container.textContent).toContain('이 사업장은 확인 중이에요');
  });

  test('계산 전·이용권 없음은 회색 글로 둔다', () => {
    expect(render(<BidValueCell cell={view(6).cell} />).getByText('계산 전').className).toContain(
      'text-ink-3'
    );
    expect(render(<BidValueCell cell={view(7).cell} />).getByText('이용권 없음')).toBeDefined();
  });

  test('값 안 받는 곳 N곳은 사업장마다 까닭을 숨은 글로 갖고, 없으면 그리지 않는다', () => {
    const screen = render(
      <NotReceivingCount
        entries={[
          { name: view(8).name, reason: '지역 미정' },
          { name: view(9).name, reason: '지역 밖' }
        ]}
      />
    );
    expect(screen.getByText('값 안 받는 곳 2곳')).toBeDefined();
    expect(screen.container.textContent).toContain(
      `(${view(8).name}: 지역 미정, ${view(9).name}: 지역 밖)`
    );
    expect(render(<NotReceivingCount entries={[]} />).container.textContent).toBe('');
  });
});
