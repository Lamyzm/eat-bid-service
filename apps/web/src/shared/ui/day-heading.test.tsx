import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { DayHeading, DayHeadingSkeleton } from './day-heading';

afterEach(cleanup);

describe('날짜 머리(day-heading)', () => {
  test('다 읽음: 날짜 16/700과 건수 글이 목록 판 위에 따라붙는다', () => {
    const screen = render(
      <DayHeading title='오늘 · 11월 23일 월' meta='내 공고 54건 · 개찰 완료 14' />
    );
    const heading = screen.getByRole('heading', { level: 3, name: '오늘 · 11월 23일 월' });
    expect(heading.className).toContain('text-subhead');
    const row = screen.container.querySelector('[data-slot="day-heading"]');
    expect(row?.className).toContain('sticky');
    expect(row?.className).toContain('top-0');
    expect(row?.className).toContain('bg-panel');
  });

  test('화면 전체가 스크롤하는 목록에서는 위 머리 아래에 붙는다', () => {
    const screen = render(<DayHeading title='11월 26일 목' meta='1건' stick='page' />);
    expect(screen.container.querySelector('[data-slot="day-heading"]')?.className).toContain(
      'top-(--workspace-header-height,0px)'
    );
  });

  test('읽는 중: 같은 안쪽과 같은 글자 줄 높이의 뼈대라 다 읽은 머리와 높이가 같다', () => {
    const screen = render(<DayHeadingSkeleton />);
    const row = screen.container.querySelector('[data-slot="day-heading-skeleton"]');
    expect(row?.className).toContain('pt-3 pb-1.5');
    expect(row?.firstElementChild?.className).toContain('text-subhead');
    expect(row?.querySelector('[data-slot="skeleton"]')?.className).toContain('h-[1lh]');
  });

  test('빈 칸: 건수 글이 없으면 날짜만 선다', () => {
    const screen = render(<DayHeading title='11월 21일 토' />);
    expect(screen.container.querySelector('[data-slot="day-heading"]')?.textContent).toBe(
      '11월 21일 토'
    );
  });

  test('업체 10곳: 긴 건수 글은 말줄임으로 끊고 날짜는 줄지 않는다', () => {
    const screen = render(
      <DayHeading
        title='11월 20일 금'
        meta='내 공고 120건 · 청솔푸드 외 9곳 · 개찰 완료 98 · 대기 중 22'
      />
    );
    expect(screen.getByRole('heading').className).toContain('shrink-0');
    expect(screen.getByText(/청솔푸드 외 9곳/).className).toContain('truncate');
  });
});
