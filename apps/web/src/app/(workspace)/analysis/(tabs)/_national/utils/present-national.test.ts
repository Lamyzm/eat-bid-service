import { describe, expect, test } from 'bun:test';

import { nationalAreasFixture } from '@/app/(workspace)/analysis/(tabs)/__fixtures__/areas';
import { legendOf, stepOf } from '@/app/(workspace)/analysis/(tabs)/_utils/map-steps';
import { presentNational } from './present-national';

describe('전국 탭 모델(presentNational)', () => {
  const view = presentNational(nationalAreasFixture('12m'), '12m');

  test('시도는 공고 많은 순이고 시도 전체를 연 공고 줄은 시군구 줄과 따로 둔다', () => {
    expect(view.sidos.map((sido) => sido.name).slice(0, 3)).toEqual(['경기', '전남광주', '서울']);
    const gyeongnam = view.sidos.find((sido) => sido.name === '경남');
    expect(gyeongnam?.whole?.name).toBe('경남 전체');
    expect(gyeongnam?.areas.map((row) => row.name)).not.toContain('경남 전체');
    expect(gyeongnam?.whole?.auctionCount).toBe(1765);
    expect(gyeongnam?.median).toEqual({ kind: 'value', text: '+0.056%p' });
  });

  test('머리 숫자와 시도 숫자는 낙찰 공고이고, 낙찰 숫자가 없는 응답(배포 중 옛 서버)이면 공고 수로 그린다', () => {
    const response = nationalAreasFixture('12m');
    expect(view.total).toBe(response.awardedCount ?? -1);
    const { awardedCount: _total, ...old } = response;
    const fallback = presentNational(
      { ...old, sidos: old.sidos.map(({ awarded: _awarded, ...sido }) => sido) },
      '12m'
    );
    expect(fallback.total).toBe(response.meta.sampleCount);
    expect(fallback.sidos[0]?.median.kind).toBe('empty');
  });

  test('지역 링크는 그 지역 상세 화면이고 기본 기간은 주소에서 뺀다', () => {
    const gimhae = view.sidos.flatMap((sido) => sido.areas).find((row) => row.name === '김해시');
    expect(gimhae?.href).toBe('/analysis/areas/4901');
    const sixMonths = presentNational(nationalAreasFixture('6m'), '6m');
    expect(sixMonths.sidos[0]?.areas[0]?.href).toBe('/analysis/areas/4001?period=6m');
  });

  test('두 도형에 걸친 시도는 도형 키 둘을 그대로 싣고 낭독 이름에 공고 수를 말한다', () => {
    const shape = view.shapes.find((item) => item.shapeKeys.length === 2);
    expect(shape?.shapeKeys).toEqual(['gwangju', 'south-jeolla']);
    expect(shape?.label).toBe('전남광주, 낙찰 공고 18,764건');
  });

  test('순위 판은 시도를 넘어 공고 많은 지역부터 서른 줄까지다', () => {
    expect(view.ranking[0]?.name).toBe('창원시');
    expect(view.ranking.length).toBeLessThanOrEqual(30);
  });
});

describe('지도 칠 단계(map-steps)', () => {
  test('사분위 넷을 파랑 위 넷 단계로, 공고 없음을 회색으로 옮기고 범례에 실제 범위를 적는다', () => {
    expect([null, 1, 2, 3, 4].map(stepOf)).toEqual(['none', 'map-2', 'map-3', 'map-4', 'map-5']);
    expect(
      legendOf([
        { quartile: 1, auctionCount: 72 },
        { quartile: 1, auctionCount: 2255 },
        { quartile: 4, auctionCount: 29236 }
      ])
    ).toEqual([
      { step: 'none', label: '0건' },
      { step: 'map-2', label: '72~2,255건' },
      { step: 'map-5', label: '29,236건' }
    ]);
  });
});
