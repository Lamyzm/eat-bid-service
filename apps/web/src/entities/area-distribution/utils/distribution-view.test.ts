import { describe, expect, test } from 'bun:test';

import { binTip, distributionSummary, medianLabel, overflowNote } from './distribution-view';
import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';

describe('분포 표시 모델 글(distribution-view)', () => {
  test('숨은 요약은 공고 수·가운데·범위 밖·우리 점을 문장으로 말한다', () => {
    expect(distributionSummary(SAMPLE_DISTRIBUTION)).toBe(
      '낙찰 공고 120건의 낙찰 값 분포예요. 낙찰 값 가운데는 하한선보다 +0.045%p 위예요. ' +
        '하한선보다 +0.300%p 넘게 위인 공고 4건은 그림 밖이에요. ' +
        '우리 사업장이 넣은 값 3건을 함께 그렸고, 그중 1건은 하한선 아래예요.'
    );
  });

  test('넘은 공고가 없으면 범위 밖 글을 두지 않는다', () => {
    expect(overflowNote({ ...SAMPLE_DISTRIBUTION, overflowCount: 0 })).toBeNull();
  });

  test('막대 팁은 구간과 공고 수·몫 두 줄이다', () => {
    expect(binTip({ fromPp: '0.04', toPp: '0.05', count: 12 }, 120)).toEqual({
      title: '하한선보다 +0.040%p~+0.050%p 위',
      detail: '공고 12건, 전체의 10%'
    });
    expect(medianLabel('0.0451')).toBe('가운데 +0.045%p');
  });
});
