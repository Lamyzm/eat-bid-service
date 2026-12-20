import { describe, expect, test } from 'bun:test';

import { cn } from './cn';

describe('클래스 충돌 해소(cn)', () => {
  test('글자 단 이름과 글자 색은 서로 지우지 않는다', () => {
    expect(cn('text-primary-foreground', 'text-body')).toBe('text-primary-foreground text-body');
  });

  test('같은 축의 글자 단은 뒤의 것이 이긴다', () => {
    expect(cn('text-body', 'text-label')).toBe('text-label');
    expect(cn('text-sm', 'text-title')).toBe('text-title');
  });

  test('반경·폭 이름도 같은 축으로 읽는다', () => {
    expect(cn('rounded-lg', 'rounded-panel')).toBe('rounded-panel');
    expect(cn('max-w-xl', 'max-w-read')).toBe('max-w-read');
  });
});

describe('부품판 이름(#913)', () => {
  test('표 글자 단(text-table)은 글자 색을 지우지 않고 옛 글자 단을 덮는다', () => {
    expect(cn('text-label text-ink-2', 'text-table')).toBe('text-ink-2 text-table');
  });

  test('칩·표지 높이와 안쪽은 옛 높이·안쪽을 덮는다', () => {
    expect(cn('h-12 px-5', 'h-chip px-chip')).toBe('h-chip px-chip');
    expect(cn('rounded-chip px-2', 'rounded-badge px-badge')).toBe('rounded-badge px-badge');
  });

  test('표 줄·칸 간격 이름도 같은 축으로 읽는다', () => {
    expect(cn('h-10', 'h-row-head')).toBe('h-row-head');
    expect(cn('p-2', 'px-cell')).toBe('p-2 px-cell');
  });
});

describe('재설계 글자 단(#1177)', () => {
  test('숫자 카드·판 제목·단추 글자 단은 글자 색을 지우지 않고 지워지지도 않는다', () => {
    expect(cn('text-stat font-extrabold', 'text-ink-1')).toBe('text-stat font-extrabold text-ink-1');
    expect(cn('text-stat-name', 'text-brand-strong')).toBe('text-stat-name text-brand-strong');
    expect(cn('text-section text-ink-1')).toBe('text-section text-ink-1');
    expect(cn('text-label', 'text-control')).toBe('text-control');
    expect(cn('text-body', 'text-subhead')).toBe('text-subhead');
  });

  test('공고 상세 숫자 카드 높이도 크기 축으로 읽는다', () => {
    expect(cn('h-40', 'h-stat-tile')).toBe('h-stat-tile');
  });
});
