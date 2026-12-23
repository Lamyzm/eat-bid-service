import { describe, expect, test } from 'bun:test';

import {
  NATIONAL_SIDOS,
  openingsResponse,
  sidoRow
} from '@/app/(workspace)/home/__fixtures__/national';
import { SIDO_MAP_SIZE } from '@/entities/sido-map/utils/sido-map-size';
import { openingsView } from './present-openings';
import { citySidoAt, sidoLabels, type SidoLabel } from './sido-labels';

function sidosOf(rows = [...NATIONAL_SIDOS]) {
  const view = openingsView(openingsResponse({ bySido: { sidos: rows, unknownRegionCount: 0 } }));
  if (view.kind !== 'day') throw new Error('개찰하는 날의 칸이 아니다');
  return view.sidos;
}

/** 화면에서 가장 크게 보이는 글자(좁은 지도는 폭의 1/24, 넓은 지도는 큰 것 1/27·작은 것 1/41)로 잰 상자다. */
function boxOf({ name, count, left, top, major }: SidoLabel, fit: 'narrow' | 'wide') {
  const size = SIDO_MAP_SIZE.width / (fit === 'narrow' ? 24 : major ? 27 : 41);
  const half = (Math.max(name.length, count.length * 0.6) * size) / 2;
  const x = (left / 100) * SIDO_MAP_SIZE.width;
  const y = (top / 100) * SIDO_MAP_SIZE.height;
  return { left: x - half, right: x + half, top: y - 1.15 * size, bottom: y + 1.15 * size };
}

function overlapping(labels: readonly SidoLabel[], fit: 'narrow' | 'wide'): readonly string[] {
  const shown = labels.filter(({ fits }) => fits.includes(fit));
  return shown.flatMap((one, index) =>
    shown.slice(index + 1).flatMap((other) => {
      const a = boxOf(one, fit);
      const b = boxOf(other, fit);
      const apart =
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      return apart ? [] : [`${one.name}-${other.name}`];
    })
  );
}

describe('이름표를 누른 자리의 도형', () => {
  const sidos = sidosOf();
  const nameAt = (shapes: readonly string[]) =>
    sidos.find(({ id }) => id === citySidoAt(sidos, shapes))?.name ?? null;

  test('작은 시도의 도형이면 그 시도이고, 도(道)의 도형이거나 빈 바다면 이름표에 맡긴다', () => {
    expect(nameAt(['daegu'])).toBe('대구');
    expect(nameAt(['sejong'])).toBe('세종');
    expect(nameAt(['gyeonggi'])).toBeNull();
    expect(nameAt([])).toBeNull();
  });

  test('오늘 개찰이 없는 작은 시도의 도형은 고를 수 없어 이름표에 맡긴다', () => {
    const without = sidos.filter(({ name }) => name !== '대구');
    expect(citySidoAt(without, ['daegu'])).toBeNull();
  });
});

describe('지도 위의 시도 이름표', () => {
  test('시안의 하루에서는 많은 여섯 시도가 크게 붙고 넓은 지도에서는 모든 시도가 붙는다', () => {
    const labels = sidoLabels(sidosOf());
    expect(labels.filter(({ major }) => major).map(({ name }) => name)).toEqual([
      '경기',
      '서울',
      '부산',
      '전북',
      '경남',
      '전남광주'
    ]);
    expect(labels.filter(({ fits }) => fits.includes('wide'))).toHaveLength(NATIONAL_SIDOS.length);
  });

  test('어느 시도가 많은 날이든 보이는 이름표는 겹치지 않고, 모든 시도의 건수가 붙는다', () => {
    // 열여섯 시도가 돌아가며 가장 많은 날을 만든다.
    for (let shift = 0; shift < NATIONAL_SIDOS.length; shift += 1) {
      const rows = NATIONAL_SIDOS.map((row, index) => ({
        ...row,
        count: NATIONAL_SIDOS[(index + shift) % NATIONAL_SIDOS.length]?.count ?? 0
      })).toSorted((left, right) => right.count - left.count);
      const labels = sidoLabels(sidosOf(rows));
      for (const fit of ['narrow', 'wide'] as const) {
        expect(overlapping(labels, fit)).toEqual([]);
        expect(labels.filter(({ fits }) => fits.includes(fit))).toHaveLength(rows.length);
      }
    }
  });

  test('도형이 여럿인 시도의 이름표는 매핑 차례와 상관없이 넓은 도형에 선다', () => {
    const jeonnam = sidoRow('13', '전남', 10, ['south-jeolla']);
    const [expected] = sidoLabels(sidosOf([jeonnam]));
    for (const shapeKeys of [
      ['gwangju', 'south-jeolla'],
      ['south-jeolla', 'gwangju']
    ] as const) {
      const [label] = sidoLabels(sidosOf([sidoRow('18', '전남광주', 10, [...shapeKeys])]));
      expect([label?.left, label?.top]).toEqual([expected?.left, expected?.top]);
    }
  });

  test('모든 시도가 똑같이 많아도 겹치지 않고, 도형이 없는 시도에는 이름표가 없다', () => {
    const same = NATIONAL_SIDOS.map((row) => ({ ...row, count: 1000 }));
    const labels = sidoLabels(sidosOf([...same, sidoRow('99', '해외', 1000, [])]));
    expect(overlapping(labels, 'narrow')).toEqual([]);
    expect(overlapping(labels, 'wide')).toEqual([]);
    expect(labels.some(({ name }) => name === '해외')).toBe(false);
  });
});
