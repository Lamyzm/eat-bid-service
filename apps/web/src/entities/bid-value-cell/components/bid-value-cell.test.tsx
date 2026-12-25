import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { LONG_NAME_CELLS } from '../__fixtures__/long-business-names';
import { presentBidValue } from '../utils/present-bid-value';
import { BidValueCell } from './bid-value-cell';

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
    expect(screen.container.textContent).toBe(`${name}90.112%`);
    expect(screen.getByText('90.112%').className).toContain('text-brand-strong');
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

  test('넣을 지역이 미정인 사업장은 `–`이고 까닭은 숨은 글이다', () => {
    const screen = render(<BidValueCell cell={view(8).cell} name={view(8).name} />);
    expect(screen.getByText('–')).toBeDefined();
    expect(screen.container.textContent).toContain('넣을 지역이 정해지면 값이 나와요');
  });

  test('공고를 열면 값이 나오는 칸은 계산 전이 아니라 값 보기로 보인다', () => {
    const screen = render(<BidValueCell cell={presentBidValue({ state: 'not-opened' })} />);
    expect(screen.container.textContent).toBe('값 보기');
  });

  test('계산 전은 회색 글로 둔다', () => {
    expect(render(<BidValueCell cell={view(6).cell} />).getByText('계산 전').className).toContain(
      'text-ink-3'
    );
  });

  test('이용권 없음은 흐린 자리값 위에 표지를 얹고 자리값은 낭독에서 뺀다', () => {
    const screen = render(<BidValueCell cell={view(7).cell} />);
    expect(screen.getByText('이용권 없음')).toBeDefined();
    const placeholder = screen.getByText('90.000%');
    expect(placeholder.getAttribute('aria-hidden')).toBe('true');
    expect(placeholder.className).toContain('blur-');
    expect(screen.container.querySelector('[data-value-locked]')).not.toBeNull();
  });

  test('큰 값 칸의 이용권 없음도 흐린 자리값이고 88% 공고의 `–`와 다르다', () => {
    const screen = render(<BidValueCell cell={view(7).cell} size='hero' />);
    expect(screen.queryByText('–')).toBeNull();
    expect(screen.getByText('이용권 없음')).toBeDefined();
    expect(screen.getByText('90.000%').getAttribute('aria-hidden')).toBe('true');
  });
});
