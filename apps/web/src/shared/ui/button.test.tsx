import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Button, buttonVariants } from './button';

describe('공통 버튼 상호작용', () => {
  test('기본 버튼은 공통 press 피드백을 사용하고 클릭 행동을 주입받는다', async () => {
    const calls: string[] = [];
    const screen = render(<Button onClick={() => calls.push('실행')}>저장</Button>);
    const button = screen.getByRole('button', { name: '저장' });

    expect(button.getAttribute('data-interaction')).toBe('press');
    await userEvent.click(button);
    expect(calls).toEqual(['실행']);
  });

  test('link와 명시적인 quiet 버튼은 위치가 움직이지 않는 상호작용을 사용한다', () => {
    const screen = render(
      <>
        <Button variant='link'>도움말</Button>
        <Button interaction='quiet'>고정 동작</Button>
      </>
    );

    expect(screen.getByRole('button', { name: '도움말' }).getAttribute('data-interaction')).toBe(
      'quiet'
    );
    expect(screen.getByRole('button', { name: '고정 동작' }).getAttribute('data-interaction')).toBe(
      'quiet'
    );
  });

  test('누름은 공통 pressable 하나가 맡고 popup 처리는 그 안에 있다', () => {
    const className = buttonVariants({ interaction: 'press' });

    expect(className).toContain('pressable');
    expect(className).not.toContain('transition-all');
    expect(className).not.toContain('translate-y-px');
  });

  test('누를 수 있는 단추는 손 모양 커서이고, 못 누르는 단추는 기본 커서다', () => {
    const classes = buttonVariants({ variant: 'ghost', interaction: 'quiet' }).split(' ');

    expect(classes).toContain('cursor-pointer');
    expect(classes).toContain('disabled:cursor-default');
    expect(classes).toContain('aria-disabled:cursor-default');
  });

  test('기본 단추는 48px·17px·bold이고 어떤 크기도 40px 아래로 내려가지 않는다', () => {
    expect(buttonVariants()).toContain('h-12');
    expect(buttonVariants()).toContain('text-body');
    expect(buttonVariants()).toContain('font-bold');
    for (const size of ['xs', 'sm', 'icon', 'icon-xs', 'icon-sm'] as const) {
      expect(buttonVariants({ size })).toMatch(/(?:^|\s)(?:h|size)-10(?:\s|$)/);
    }
  });
});

describe('부품판 단추 갈래(#913)', () => {
  test('칩 갈래는 크기를 주지 않아도 칩 높이(28)·반경 7·글 13이고 옛 48 높이가 남지 않는다', () => {
    const screen = render(<Button variant='chip'>1년</Button>);
    const className = screen.getByRole('button', { name: '1년' }).className;

    expect(className).toContain('h-chip');
    expect(className).toContain('rounded-chip');
    expect(className).toContain('text-table');
    expect(className).not.toContain('h-12');
    expect(className).not.toContain('text-body');
  });

  test('걸린 조건 칩은 파랑 글과 옅은 파랑 면이다', () => {
    const screen = render(<Button variant='chip-brand'>새 3건 · 맨 위로</Button>);
    const className = screen.getByRole('button').className;

    expect(className).toContain('bg-brand-weak');
    expect(className).toContain('text-brand-strong');
  });

  test('보통 단추(36·반경 9)와 큰 단추(48·반경 10)는 글 14/600이다', () => {
    const screen = render(
      <>
        <Button variant='neutral' size='md'>
          조건 풀기
        </Button>
        <Button size='cta'>eaT에서 열기</Button>
      </>
    );
    const md = screen.getByRole('button', { name: '조건 풀기' }).className;
    const cta = screen.getByRole('button', { name: 'eaT에서 열기' }).className;

    expect(md).toContain('h-nav');
    expect(md).toContain('rounded-nav');
    expect(md).toContain('bg-press');
    expect(cta).toContain('h-12');
    expect(cta).toContain('rounded-cta');
    for (const className of [md, cta]) {
      expect(className).toContain('text-label');
      expect(className).toContain('font-semibold');
      expect(className).not.toContain('font-bold');
    }
  });

  test('옛 기본 크기는 그대로 48·17이다', () => {
    const className = buttonVariants({});

    expect(className).toContain('h-12');
    expect(className).toContain('text-body');
  });
});
