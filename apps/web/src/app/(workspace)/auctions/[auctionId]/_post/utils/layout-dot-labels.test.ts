import { describe, expect, test } from 'bun:test';

import { LONG_BUSINESS_NAMES } from '@/entities/bid-value-cell/__fixtures__/long-business-names';

import {
  layoutDotLabels,
  MAX_LANES,
  shortName,
  type DotLabelInput,
  type PlacedLabel
} from './layout-dot-labels';

/** 그림 폭은 화면 폭에서 판 안쪽 여백과 오른쪽 칸을 뺀 값이다(1366·1920·3840은 오른쪽 칸 옆, 400은 한 줄). */
const PLOT_WIDTHS = { 1366: 880, 1920: 1430, 3840: 3330, 400: 320 } as const;

/** 번호 표지 반 폭이다(한 자리 7.6px, 양옆 틈 3px). */
const half = (value: number) => (String(value).length * 7.6 + 6) / 2;

function overlaps(left: PlacedLabel, right: PlacedLabel): boolean {
  return (
    left.lane === right.lane &&
    left.left < right.left + right.width &&
    right.left < left.left + left.width
  );
}

function longNameLabels(width: number): DotLabelInput[] {
  const winner: DotLabelInput = {
    id: 'win',
    x: width * 0.2,
    name: null,
    tail: '낙찰 값 90.048%',
    number: null
  };
  const mine = LONG_BUSINESS_NAMES.map((name, index) => ({
    id: `mine-${index}`,
    // 실제 공고처럼 하한선 둘레에 몰린다 — 그림 폭의 15%~60% 안에 열 곳.
    x: width * (0.15 + index * 0.05),
    name,
    tail: `내 값 90.${String(100 + index * 37).padStart(3, '0')}%`,
    number: index + 1
  }));
  return [winner, ...mine];
}

describe('점 이름표 겹침 규칙(§6.6)', () => {
  test('긴 실명 열 곳을 400·1366·1920·3840폭에 놓으면 겹침 0·줄 둘 이하·모든 내 점이 이름표나 번호를 가진다', () => {
    for (const width of Object.values(PLOT_WIDTHS)) {
      const labels = longNameLabels(width);
      const layout = layoutDotLabels(labels, width);
      for (const [index, left] of layout.labels.entries()) {
        expect(left.lane).toBeLessThan(MAX_LANES);
        expect(left.left).toBeGreaterThanOrEqual(0);
        expect(left.left + left.width).toBeLessThanOrEqual(width);
        for (const right of layout.labels.slice(index + 1))
          expect(overlaps(left, right)).toBe(false);
      }
      const covered = new Set([
        ...layout.labels.map((label) => label.id),
        ...layout.numbered.map((mark) => mark.id)
      ]);
      for (const label of labels) expect(covered.has(label.id)).toBe(true);
      expect(layout.labels.some((label) => label.id === 'win')).toBe(true);
    }
  });

  test('번호 표지는 몰려도 같은 줄에서 겹치지 않게 위로 쌓는다', () => {
    // 400폭 실측 꼴: 열 곳이 그림 폭 330px 중 50px 안에 몰렸다.
    const labels: DotLabelInput[] = [
      { id: 'win', x: 60, name: null, tail: '낙찰 값 90.048%', number: null },
      ...LONG_BUSINESS_NAMES.map((name, index) => ({
        id: `mine-${index}`,
        x: 62 + index * 5,
        name,
        tail: '내 값 90.100%',
        number: index + 1
      }))
    ];
    const layout = layoutDotLabels(labels, 330);
    expect(layout.mode).toBe('numbered');
    // web tsconfig lib이 지원 하한(ES2023, #1105)이라 ES2024 Map.groupBy 대신 손으로 묶는다.
    const byLane = new Map<number, typeof layout.numbered>();
    for (const mark of layout.numbered)
      byLane.set(mark.lane, [...(byLane.get(mark.lane) ?? []), mark]);
    for (const marks of byLane.values()) {
      for (const [index, mark] of marks.entries()) {
        const next = marks[index + 1];
        if (next === undefined) continue;
        expect(mark.x + half(mark.number)).toBeLessThanOrEqual(next.x - half(next.number));
      }
    }
  });

  test('넉넉하면 온 이름으로 둔다', () => {
    const layout = layoutDotLabels(
      [
        { id: 'win', x: 100, name: null, tail: '낙찰 값 90.048%', number: null },
        { id: 'a', x: 600, name: '사업장 1', tail: '내 값 90.502%', number: 1 }
      ],
      900
    );
    expect(layout.mode).toBe('full');
    expect(layout.labels.find((label) => label.id === 'a')?.text).toBe('사업장 1 내 값 90.502%');
  });

  test('짧은 꼴은 이름 앞 여덟 자 뒤에 말줄임표를 단다', () => {
    expect(shortName('평창영월정선축산업협동조합')).toBe('평창영월정선축산…');
    expect(shortName('사업장 1')).toBe('사업장 1');
  });
});
