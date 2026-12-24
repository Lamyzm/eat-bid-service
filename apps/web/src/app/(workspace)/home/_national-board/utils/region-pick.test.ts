import { describe, expect, test } from 'bun:test';

import { filterOf, openingPick, pickNation, pickSido, pickSigungus } from './region-pick';

describe('지역 고르기', () => {
  test('처음에는 한 시도를 타일에 보이면서 목록은 전국이다', () => {
    expect(filterOf(openingPick('15'))).toEqual({ sido: null, sigungus: [] });
  });

  test('시도를 고르면 타일도 그 시도로 바뀌고 앞에서 고른 시군구는 남지 않는다', () => {
    const picked = pickSigungus(pickSido('15'), ['653']);
    expect(filterOf(picked)).toEqual({ sido: '15', sigungus: ['653'] });
    expect(pickSido('2')).toEqual({ look: '2', scope: 'sido', sigungus: [] });
  });

  test('전국을 고른 채 시군구를 누르면 그 시도 안에서 고른 것이 된다', () => {
    expect(filterOf(pickSigungus(openingPick('15'), ['653']))).toEqual({
      sido: '15',
      sigungus: ['653']
    });
  });

  test('시군구를 모두 끄면 시도 전체로, 전국을 누르면 보던 타일을 두고 전국으로 돌아간다', () => {
    const picked = pickSigungus(pickSido('15'), ['653', '714']);
    expect(filterOf(pickSigungus(picked, []))).toEqual({ sido: '15', sigungus: [] });
    expect(pickNation(picked)).toEqual({ look: '15', scope: 'nation', sigungus: [] });
  });

  test('시군구를 누른 차례가 달라도 같은 목록을 묻는다', () => {
    const pick = pickSido('15');
    expect(filterOf(pickSigungus(pick, ['714', '653']))).toEqual(
      filterOf(pickSigungus(pick, ['653', '714']))
    );
  });
});
