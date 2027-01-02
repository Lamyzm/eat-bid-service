import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import type { SidoView } from '../utils/present-area-full';
import { AreaMap } from './area-map';

/** eaT 참가제한지역은 통합 전 코드(광주·전남)와 통합 코드(전남광주)를 함께 쓴다. */
const sido = (code: string, name: string, count: number, shapeKeys: readonly string[]) =>
  ({ code, name, count, shapeKeys, opacity: 0.5, lit: false }) satisfies SidoView;
const MERGED = [
  sido('05', '광주', 3, ['gwangju']),
  sido('13', '전남', 5, ['south-jeolla']),
  sido('18', '전남광주', 7, ['gwangju', 'south-jeolla'])
];

describe('참가 제한 지역 지도의 이름표', () => {
  test('통합 전 코드와 통합 코드가 함께 와도 같은 점에 선 이름표가 없고, 세 지역의 이름과 건수는 그대로다', () => {
    const markup = renderToStaticMarkup(<AreaMap sidos={MERGED} look='18' onLook={() => {}} />);
    const spots = [...markup.matchAll(/style="left:([\d.]+)%;top:([\d.]+)%"/g)].map(
      ([, left, top]) => `${left} ${top}`
    );

    expect(spots.length).toBeGreaterThan(0);
    expect(new Set(spots).size).toBe(spots.length);
    for (const [name, count] of [['광주', 3], ['전남', 5], ['전남광주', 7]] as const)
      expect(markup).toContain(`>${name}<b>${count}</b>`);
  });

  test('도형을 나눠 갖지 않는 시도는 저마다의 자리에 선다', () => {
    const markup = renderToStaticMarkup(
      <AreaMap sidos={MERGED.slice(0, 2)} look={null} onLook={() => {}} />
    );

    expect(markup.match(/data-slot="area-map-spot"/g)).toHaveLength(2);
  });
});
