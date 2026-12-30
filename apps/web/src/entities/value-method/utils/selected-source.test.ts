import { describe, expect, test } from 'bun:test';
import type {
  MyValueMethodWinsV1Response,
  SelectableValueMethod
} from '@eatbid/contracts/api/v1/me';

import {
  mergedMethod,
  monthSource,
  onlyMonth,
  selectedSourceOf,
  shownMethods,
  sourceRuns
} from './selected-source';

type Months = readonly (readonly [string, SelectableValueMethod | null, number?])[];

const responseOf = (sole: SelectableValueMethod | null, months: Months) =>
  ({
    methods: [
      {
        method: 'selected',
        months: months.map(([month, , compared = 3]) => ({ month, figures: { compared } }))
      }
    ],
    selectedSource: { method: sole, months: months.map(([month, method]) => ({ month, method })) }
  }) as unknown as MyValueMethodWinsV1Response;

const run = (
  from: number,
  through: number,
  method: SelectableValueMethod | null,
  year = 2026
): Months =>
  Array.from(
    { length: through - from + 1 },
    (_, index) => [`${year}-${String(from + index).padStart(2, '0')}`, method] as const
  );
const sourceOf = (sole: SelectableValueMethod | null, ...runs: Months[]) =>
  selectedSourceOf(responseOf(sole, runs.flat()));

describe('보는 범위의 eatbid 추천이 어느 방식인가', () => {
  test('범위 전체가 한 방식과 같으면 그 방식을 따로 세우지 않고 eatbid 추천으로 읽는다', () => {
    const source = sourceOf('k2', run(10, 12, 'k2'));
    expect(shownMethods(source.sole)).toEqual(['selected', 'b0', 'v6']);
    expect(mergedMethod('k2', source.sole)).toBe('selected');
    expect(mergedMethod('b0', source.sole)).toBe('b0');
    expect(sourceRuns(source)).toBeNull();
  });

  test('달마다 다르면 합치지 않고 어느 달이 어느 방식인지 적는다', () => {
    const source = sourceOf(null, run(1, 9, 'v6'), run(10, 12, 'k2'));
    expect(shownMethods(source.sole)).toEqual(['selected', 'k2', 'b0', 'v6']);
    expect(sourceRuns(source)).toBe('1~9월 V6, 10~12월 K2');
    expect(monthSource(source, '2026-09')).toBe('v6');
  });

  test('해를 넘겨 이어진 달은 앞뒤 달을 모두 적는다', () => {
    const source = sourceOf(null, run(2, 9, 'v6'), run(10, 12, 'k2'), run(1, 1, 'k2', 2027));
    expect(sourceRuns(source)).toBe('2~9월 V6, 10월~1월 K2');
  });

  test('사업장마다 다르거나 값을 나눈 달이 끼면 그 달을 빠뜨린 글을 적지 않는다', () => {
    const source = sourceOf(null, run(9, 9, 'v6'), run(10, 11, null), run(12, 12, 'v6'));
    expect(sourceRuns(source)).toBeNull();
    expect(monthSource(source, '2026-09')).toBe('v6');
    expect(monthSource(source, '2026-10')).toBeNull();
    expect(sourceRuns(sourceOf(null, run(1, 12, null)))).toBeNull();
  });

  test('견준 공고가 없는 달은 이어진 달을 끊지 않는다', () => {
    const source = selectedSourceOf(
      responseOf(null, [
        ['2026-08', 'v6'],
        ['2026-09', null, 0],
        ['2026-10', 'v6'],
        ['2026-11', 'k2']
      ])
    );
    expect(sourceRuns(source)).toBe('8~10월 V6, 11월 K2');
  });

  test('응답에 그 칸이 없으면 모르는 것이라 합치지 않는다', () => {
    const source = selectedSourceOf({ ...responseOf(null, []), selectedSource: undefined });
    expect(source).toEqual({ sole: null, months: [] });
    expect(sourceRuns(source)).toBeNull();
    expect(monthSource(source, '2026-12')).toBeNull();
  });

  test('달 이름이 겹치거나 세 번 넘게 바뀌면 한 줄로 적지 않는다', () => {
    expect(sourceRuns(sourceOf(null, run(1, 12, 'v6', 2025), run(1, 1, 'k2')))).toBeNull();
    expect(
      sourceRuns(sourceOf(null, run(1, 1, 'v6'), run(2, 2, 'k2'), run(3, 3, 'v6'), run(4, 4, 'b0')))
    ).toBeNull();
  });

  test('범위를 한 달로 좁히면 섞인 해에서도 그달의 방식 하나로 읽는다', () => {
    const source = sourceOf(null, run(1, 9, 'v6'), run(10, 11, 'k2'), run(12, 12, null));
    expect(onlyMonth(source, '2026-09').sole).toBe('v6');
    expect(onlyMonth(source, '2026-10').sole).toBe('k2');
    expect(onlyMonth(source, '2026-12').sole).toBeNull();
    expect(sourceRuns(onlyMonth(source, '2026-12'))).toBeNull();
  });
});
