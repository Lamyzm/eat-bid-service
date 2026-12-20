import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { act, cleanup, render } from '@testing-library/react';

import { GlassHeader } from './glass-header';

type Report = (entries: { isIntersecting: boolean }[]) => void;

let report: Report | null = null;
const original = globalThis.IntersectionObserver;

/** 표지가 보이는지 시험이 정해 알리는 가짜 관찰자다. 실제 스크롤 없이 유리 판정만 본다. */
class FakeObserver {
  constructor(callback: Report) {
    report = callback;
  }
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  (globalThis as { IntersectionObserver: unknown }).IntersectionObserver = FakeObserver;
});

afterEach(() => {
  cleanup();
  report = null;
  (globalThis as { IntersectionObserver: unknown }).IntersectionObserver = original;
});

describe('위 머리 유리(glass-header)', () => {
  test('맨 위에서는 유리 표시 없이 그리고, 맨 위 표지가 화면 밖으로 나가면 유리로, 돌아오면 다시 투명으로 바뀐다', () => {
    const screen = render(
      <GlassHeader>
        <span>로고</span>
      </GlassHeader>
    );
    const header = screen.container.querySelector('[data-slot="workspace-header"]');
    expect(header?.hasAttribute('data-header-glass')).toBe(true);
    expect(header?.getAttribute('data-scrolled')).toBeNull();

    act(() => report?.([{ isIntersecting: false }]));
    expect(header?.getAttribute('data-scrolled')).toBe('true');

    act(() => report?.([{ isIntersecting: true }]));
    expect(header?.getAttribute('data-scrolled')).toBeNull();
  });

  test('맨 위 표지는 낭독기에 읽히지 않는다', () => {
    const screen = render(
      <GlassHeader>
        <span>로고</span>
      </GlassHeader>
    );
    const sentinel = screen.container.querySelector('[data-slot="header-scroll-sentinel"]');
    expect(sentinel?.getAttribute('aria-hidden')).toBe('true');
  });
});
