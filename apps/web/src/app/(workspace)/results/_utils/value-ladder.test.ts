import { describe, expect, test } from 'bun:test';

import { ladderLines, placeLadder } from './value-ladder';

const value = (rate: string) => ({
  rate: { value: rate, unit: 'percentage-points' as const },
  amount: { amount: '1000000', currency: 'KRW' as const }
});
const replay = (rate: string, belowFloor = false) => ({
  value: value(rate),
  won: false,
  belowFloor
});
const none = { selected: null, k2: null, b0: null, v6: null };
const options = { picked: 'k2' as const, sole: null, mineName: (id: string) => `사업장${id}` };

describe('값 사다리의 줄', () => {
  test('큰 값부터 서고, 같은 값의 사업장과 방식은 한 줄로 묶는다', () => {
    const lines = ladderLines(
      {
        floor: value('88.0000'),
        winning: value('88.5000'),
        mine: [
          { businessId: '1', value: value('89.0000'), result: 'above-floor', methods: none },
          { businessId: '2', value: value('89.0000'), result: 'above-floor', methods: none },
          { businessId: '3', value: value('87.9000'), result: 'below-floor', methods: none }
        ],
        methods: {
          selected: replay('88.2000'),
          k2: replay('88.2000'),
          b0: null,
          v6: replay('87.0000', true)
        }
      },
      options
    );
    expect(lines.map(({ name, gap, below }) => [name, gap, below])).toEqual([
      ['사업장1 외 1곳', '+0.500%p', false],
      ['실제 낙찰', null, false],
      ['eatbid 추천, K2', '\u22120.300%p', false],
      ['하한', '\u22120.500%p', false],
      ['사업장3', '\u22120.600%p', true],
      ['V6', '\u22121.500%p', true]
    ]);
    expect(lines.filter(({ picked }) => picked).map(({ mark }) => mark)).toEqual([
      { kind: 'method', method: 'k2' }
    ]);
  });

  test('%가 같아도 하한미달과 하한을 넘긴 값은 한 줄로 묶지 않는다', () => {
    const lines = ladderLines(
      {
        floor: null,
        winning: value('88.5000'),
        mine: [
          { businessId: '1', value: value('88.0000'), result: 'below-floor', methods: none },
          { businessId: '2', value: value('88.0000'), result: 'above-floor', methods: none }
        ],
        methods: none
      },
      options
    );
    expect(lines.slice(1).map(({ name, below }) => [name, below])).toEqual([
      ['사업장1', true],
      ['사업장2', false]
    ]);
    expect(new Set(lines.map(({ key }) => key)).size).toBe(lines.length);
  });

  test('유찰된 공고에서도 하한미달인 값은 속을 비운다', () => {
    const lines = ladderLines(
      {
        floor: value('88.0000'),
        winning: null,
        mine: [
          { businessId: '1', value: value('87.9000'), result: 'failed', methods: none },
          { businessId: '2', value: value('88.1000'), result: 'failed', methods: none }
        ],
        methods: none
      },
      options
    );
    expect(lines.map(({ name, below }) => [name, below])).toEqual([
      ['사업장2', false],
      ['하한', false],
      ['사업장1', true]
    ]);
  });

  test('그 달의 eatbid 추천이 K2면 K2 줄을 따로 세우지 않고, K2를 골라 보고 있어도 추천 줄을 짚는다', () => {
    const lines = ladderLines(
      {
        floor: null,
        winning: value('88.5000'),
        mine: [{ businessId: '1', value: value('89.0000'), result: 'above-floor', methods: none }],
        methods: { ...none, selected: replay('88.2000'), k2: replay('88.2000') }
      },
      { ...options, sole: 'k2' }
    );
    expect(lines.map(({ name, picked }) => [name, picked])).toEqual([
      ['사업장1', false],
      ['실제 낙찰', false],
      ['eatbid 추천 K2', true]
    ]);
  });

  test('내 사업장이 낙찰했으면 내 값과 낙찰값을 한 줄로 합친다', () => {
    const lines = ladderLines(
      {
        floor: null,
        winning: value('88.5000'),
        mine: [{ businessId: '1', value: value('88.5000'), result: 'won', methods: none }],
        methods: none
      },
      options
    );
    expect(lines.map(({ name }) => name)).toEqual(['사업장1 낙찰']);
  });
});

describe('값 사다리의 자리', () => {
  test('붙은 값의 이름표를 벌리고, 어느 이름표도 그림 밖으로 나가지 않는다', () => {
    const { height, dots, labels } = placeLadder([90, 89.99, 88.01, 88], 20, 2);
    expect(height).toBe(20);
    expect(dots[0]).toBe(1);
    expect(dots[3]).toBe(19);
    expect(labels).toEqual([1, 3, 17, 19]);
  });

  test('줄이 자리보다 많으면 그림이 늘어난다', () => {
    expect(placeLadder([5, 4, 3, 2, 1], 4, 2).height).toBe(10);
  });

  test('값이 하나면 가운데에 선다', () => {
    expect(placeLadder([90], 10, 2)).toEqual({ height: 10, dots: [5], labels: [5] });
  });
});

test('자릿수가 빠진 값이 하나 있어도 나머지 점이 한곳에 몰리지 않는다', () => {
  const { dots } = placeLadder([92, 91, 90, 8.8], 20, 1);
  expect(dots[2]! - dots[0]!).toBeGreaterThan(5);
  expect(dots[3]).toBeCloseTo(19.5);
});
