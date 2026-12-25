import { describe, expect, test } from 'bun:test';

import {
  assignment,
  notice,
  rate,
  won
} from '@/app/(admin)/admin/value-orders/__fixtures__/value-orders';

import { valueAxisLayout } from './value-axis-layout';

function withRates(rates: readonly string[], floor: string | null = null) {
  return notice({
    floor: floor === null ? null : { rate: rate(floor), amount: won('880000.00') },
    assignments: rates.map((value, index) =>
      assignment({
        registeredBusinessId: String(index + 1),
        sequence: index + 1,
        value: { rate: rate(value), amount: won('895000.00') }
      })
    )
  });
}

describe('값 축', () => {
  test('값 하나는 가운데 놓는다', () => {
    const layout = valueAxisLayout(withRates(['89.500']));
    expect(layout.points.map(({ left }) => left)).toEqual([50]);
    expect(layout.floor).toBeNull();
  });

  test('가장 낮은 값과 높은 값이 축의 두 끝이고 하한선도 같은 축에 놓인다', () => {
    const layout = valueAxisLayout(withRates(['90.000', '89.000'], '88.000'));
    expect(layout.points.map(({ sequence, left }) => [sequence, left])).toEqual([
      [2, 50],
      [1, 100]
    ]);
    expect(layout.floor?.left).toBe(0);
  });

  test('이름표가 겹칠 만큼 가까운 값은 아래 줄로 내린다', () => {
    const layout = valueAxisLayout(withRates(['89.500', '89.510', '89.520']));
    expect(layout.points.map(({ row }) => row)).toEqual([0, 1, 2]);
    expect(layout.rowCount).toBe(3);
  });
});
