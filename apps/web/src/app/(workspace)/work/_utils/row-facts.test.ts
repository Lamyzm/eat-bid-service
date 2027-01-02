import { describe, expect, test } from 'bun:test';

import { notice } from '../__fixtures__/notices';
import { presentNotice } from './present-notices';
import { rowFacts } from './row-facts';

const factsOf = (over: Record<string, unknown> = {}) =>
  rowFacts(presentNotice(notice('1', over as never)));

describe('목록 줄에 적는 사실(row-facts)', () => {
  test('지역 자리에는 지역을, 값을 넣는 줄에는 하한율을 적는다', () => {
    expect(factsOf()).toMatchObject({
      subject: '육류, 가금류',
      rest: '경남 김해시',
      base: '14,381,340원',
      floor: '하한율 90%',
      rate: '하한율 90%'
    });
  });

  test('재공고와 바뀐 공고는 두 자리 모두 뒤에 적는다', () => {
    expect(factsOf({ changeKind: { code: '003' } })).toMatchObject({
      rest: '경남 김해시, 재공고',
      rate: '하한율 90%, 재공고'
    });
  });

  test('관측하지 못한 것은 모른다고 적는다', () => {
    expect(factsOf({ eligibilityAreas: null, baseAmount: null, floorRate: null })).toMatchObject({
      rest: '지역 모름',
      base: '기초금액 모름',
      rate: '하한율 모름'
    });
  });
});
