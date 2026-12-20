import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { PanelHeading } from './panel-heading';
import { Skeleton } from './skeleton';

afterEach(cleanup);

describe('판 머리(panel-heading)', () => {
  test('다 읽음: 제목 20/28과 보조 글, 판 이름을 앞에 붙인 전체 링크가 한 줄에 선다', () => {
    const screen = render(
      <PanelHeading title='마감 임박 넣을 공고' note='이번 주 3건' more={{ href: '/work' }} />
    );
    const heading = screen.getByRole('heading', { level: 2, name: '마감 임박 넣을 공고' });
    expect(heading.className).toContain('text-section');
    expect(screen.getByText('이번 주 3건').className).toContain('text-table');
    const more = screen.getByRole('link', { name: '마감 임박 넣을 공고 전체 보기' });
    expect(more.getAttribute('href')).toBe('/work');
    expect(more.textContent).toBe('전체');
    expect(more.className).toContain('cursor-pointer');
  });

  test('읽는 중: 보조 글 자리에 뼈대를 넣어도 줄 높이는 32 이상 그대로다', () => {
    const screen = render(
      <PanelHeading title='이번 달 내 개찰' note={<Skeleton className='h-4 w-16' />} />
    );
    const row = screen.container.querySelector('[data-slot="panel-heading"]');
    expect(row?.className).toContain('min-h-8');
    expect(row?.querySelector('[data-slot="skeleton"]')).toBeTruthy();
  });

  test('빈 칸·읽기 실패: 보조 글이 없으면 자리만 비우고 전체 링크는 오른쪽 끝을 지킨다', () => {
    const screen = render(<PanelHeading title='월별 결과' more={{ href: '/results' }} />);
    const row = screen.container.querySelector('[data-slot="panel-heading"]');
    expect(row?.children[1]?.className).toContain('flex-1');
    expect(row?.lastElementChild?.tagName).toBe('A');
  });

  test('업체 1곳: 보조 글이 사업장 이름 하나면 그대로 보인다', () => {
    const screen = render(<PanelHeading title='월별 결과' note='청솔푸드' />);
    expect(screen.getByText('청솔푸드')).toBeTruthy();
  });

  test('업체 10곳: 긴 보조 글은 말줄임으로 끊고 제목과 전체 링크는 줄지 않는다', () => {
    const screen = render(
      <PanelHeading
        as='h3'
        title='eatbid 값이었다면 낙찰된 공고'
        note='청솔푸드 외 9곳 · 2026년 11월 1일부터 11월 30일까지'
        more={{ href: '/results' }}
      />
    );
    expect(screen.getByRole('heading', { level: 3 })).toBeTruthy();
    expect(screen.getByText(/청솔푸드 외 9곳/).className).toContain('truncate');
    expect(screen.getByRole('link').className).toContain('shrink-0');
  });
});
