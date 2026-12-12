import { afterEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';

/** 연장 취소 뒤 화면 다시 받기는 Next 라우터 몫이라 여기서는 대역으로 둔다. 이 시험은 줄 꼴만 본다. */
const real = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => {} })
}));

const { TodayBand } = await import('./today-band');

afterEach(cleanup);

const today = Temporal.PlainDate.from('2026-12-12');

function show(names: readonly string[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TodayBand
        today={today}
        items={names.map((name, index) => ({
          workspaceId: String(index + 1),
          accountPassId: String(index + 10),
          previousEndsAt: '2027-01-11T15:00:00Z',
          nextEndsAt: '2027-02-11T15:00:00Z',
          name
        }))}
      />
    </QueryClientProvider>
  );
}

describe('오늘 연장 띠', () => {
  test('건마다 공식 Item 뼈대의 한 줄이고, 이름·만료일과 연장 취소 단추를 가진다', () => {
    const screen = show(['청솔푸드', '동원축산']);
    const rows = screen.getAllByRole('listitem');
    expect(rows.length).toBe(2);
    for (const row of rows) {
      expect(row.getAttribute('data-slot')).toBe('item');
      expect(row.querySelector('[data-slot="item-content"]')?.textContent).toContain('만료일');
    }
    expect(screen.getByRole('button', { name: '청솔푸드 연장 취소' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '동원축산 연장 취소' })).toBeTruthy();
  });

  test('줄 사이는 아랫줄 하나로 나뉘고 마지막 줄은 띠 테두리에 맡기며, 둥근 테두리 칸이 되지 않는다', () => {
    const screen = show(['청솔푸드']);
    const classes = screen.getByRole('listitem').className.split(' ');
    expect(classes).toEqual(
      expect.arrayContaining(['rounded-none', 'border-0', 'border-b', 'last:border-b-0'])
    );
    expect(classes).not.toContain('rounded-lg');
    expect(classes).not.toContain('flex-wrap');
  });

  test('오늘 연장한 곳이 없으면 띠를 그리지 않는다', () => {
    const screen = show([]);
    expect(screen.container.querySelector('[data-slot="today-extensions"]')).toBeNull();
  });
});
