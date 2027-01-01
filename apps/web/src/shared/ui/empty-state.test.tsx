import { describe, expect, mock, test } from 'bun:test';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * 서버 화면 다시 받기는 Next 라우터 몫이다. 여기서는 단추가 그 길을 부르는지만 본다. bun의 `mock.module`은 되돌려지지 않아 같은
 * 프로세스의 다른 시험에도 남는다 — 라우터를 Context로 주입하는 시험이 생기면 이 대역을 그 방식으로 바꾼다.
 */
const real = await import('next/navigation');
let refreshed = 0;
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => (refreshed += 1) })
}));

const { EmptyState, ReadFailure } = await import('./empty-state');

describe('빈 상태와 읽기 실패 덩이', () => {
  test('빈 상태는 공식 Empty 조각 위에 제목·상태말·설명·행동을 그리고, 없는 줄은 자리도 만들지 않는다', () => {
    const full = render(
      <EmptyState
        title='열린 경보가 없어요'
        status='0건'
        description='마지막 감시 3분 전'
        action={<button type='button'>다시 보기</button>}
      />
    );
    const block = full.getByRole('status');
    expect(block.querySelector('[data-slot="empty-title"]')?.textContent).toBe(
      '열린 경보가 없어요'
    );
    expect(block.querySelector('[data-slot="empty-description"]')?.textContent).toBe(
      '마지막 감시 3분 전'
    );
    expect(block.querySelector('[data-slot="empty-content"]')?.textContent).toBe('다시 보기');
    expect(block.textContent).toContain('0건');
    // 공식 Empty의 가운데 정렬 꼴이 남으면 판 안 덩이의 글이 가운데로 간다(덮어쓰기가 빠졌을 때).
    expect(block.className).not.toContain('text-center');
    expect(block.className).not.toContain('items-center');
    full.unmount();

    const bare = render(<EmptyState title='감시 기록이 없어요' />);
    const only = bare.getByRole('status');
    expect(only.querySelector('[data-slot="empty-description"]')).toBeNull();
    expect(only.querySelector('[data-slot="empty-content"]')).toBeNull();
    expect(only.textContent).toBe('감시 기록이 없어요');
  });

  test('다시 읽는 중에는 다시 시도가 잠기고 실패 글은 그대로 있다', () => {
    const screen = render(<ReadFailure subject='전화할 곳' onRetry={() => {}} retrying />);
    expect(screen.getByRole('alert').textContent).toContain('전화할 곳');
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });

  test('읽기 실패는 알림으로 읽히고, 다시 시도는 넘긴 다시 읽기를 부른 뒤 초점을 제목으로 돌린다', async () => {
    const user = userEvent.setup();
    let retried = 0;
    const screen = render(<ReadFailure subject='넣을 지역' onRetry={() => (retried += 1)} />);
    const alert = screen.getByRole('alert');
    const title = alert.querySelector('[data-slot="empty-title"]');
    expect(title?.textContent).toBe('넣을 지역을 불러오지 못했어요');

    await user.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(retried).toBe(1);
    expect(refreshed).toBe(0);
    expect(document.activeElement).toBe(title);
  });

  test('다시 읽을 길을 넘기지 않으면 서버 화면을 다시 받는다', async () => {
    const user = userEvent.setup();
    refreshed = 0;
    const screen = render(<ReadFailure subject='결과' size='page' />);

    await user.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(refreshed).toBe(1);
  });

  test('그림을 주면 시안의 가운데 덩이다 — 선 아이콘 40·제목 16/700·설명 글자 3', () => {
    const screen = render(
      <EmptyState
        art={{ kind: 'icon', icon: 'inbox' }}
        title='고른 결과에 맞는 공고가 없어요'
        description='다른 기간을 골라 보세요'
      />
    );
    const block = screen.getByRole('status');
    expect(block.className).toContain('text-center');
    expect(block.getAttribute('data-tone')).toBe('empty');
    expect(block.querySelector('svg')?.getAttribute('class')).toContain('size-10');
    expect(block.querySelector('[data-slot="empty-title"]')?.className).toContain('text-subhead');
    expect(block.querySelector('[data-slot="empty-description"]')?.className).toContain(
      'text-label'
    );
  });

  test('홈의 빈 상태는 3D 그림이고, 작은 판 안에서는 그림이 96에서 64로 준다', () => {
    const section = render(
      <EmptyState art={{ kind: 'figure', figure: 'hot-beverage' }} title='아직 없어요' />
    );
    const big = section.container.querySelector('img[data-figure="hot-beverage"]');
    expect(big?.getAttribute('width')).toBe('96');
    expect(big?.getAttribute('alt')).toBe('');
    section.unmount();
    const compact = render(
      <EmptyState
        size='compact'
        art={{ kind: 'figure', figure: 'hot-beverage' }}
        title='아직 없어요'
      />
    );
    expect(compact.container.querySelector('img')?.getAttribute('width')).toBe('64');
  });

  test('대기 상태는 점선 테두리로 빈 상태와 모양을 달리하고 설명이 한 단 작다', () => {
    const screen = render(
      <EmptyState
        tone='waiting'
        art={{ kind: 'icon', icon: 'inbox' }}
        title='명단을 기다리는 중이에요'
        description='명단은 보통 개찰 뒤 21~24분에 나와요.'
      />
    );
    const block = screen.getByRole('status');
    expect(block.getAttribute('data-tone')).toBe('waiting');
    expect(block.className).toContain('border-dashed');
    expect(block.querySelector('[data-slot="empty-description"]')?.className).toContain(
      'text-table'
    );
  });

  test('대기 상태의 3D 그림은 판 크기와 상관없이 56이다', () => {
    const screen = render(
      <EmptyState
        tone='waiting'
        art={{ kind: 'figure', figure: 'trophy' }}
        title='명단을 기다리는 중이에요'
      />
    );
    expect(screen.container.querySelector('img')?.getAttribute('width')).toBe('56');
  });

  test('그림을 준 읽기 실패도 같은 가운데 덩이로 알림으로 읽힌다', () => {
    const screen = render(
      <ReadFailure subject='개찰' onRetry={() => {}} art={{ kind: 'icon', icon: 'inbox' }} />
    );
    const alert = screen.getByRole('alert');
    expect(alert.className).toContain('text-center');
    expect(alert.textContent).toContain('개찰을 불러오지 못했어요');
  });

  test('업체 10곳: 사업장 이름이 긴 제목도 덩이 폭 안에서 어절 단위로 꺾인다', () => {
    const screen = render(
      <EmptyState
        art={{ kind: 'icon', icon: 'inbox' }}
        title='해들푸드 외 9곳은 이번 달 넣은 공고가 없어요'
      />
    );
    const header = screen.getByRole('status').querySelector('[data-slot="empty-header"]');
    expect(header?.className).toContain('max-w-notice');
  });
});
