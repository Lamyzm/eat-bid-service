import { describe, expect, test } from 'bun:test';

import {
  binTip,
  distributionSummary,
  foldedNote,
  markTip,
  medianLabel,
  overflowNote
} from './distribution-view';
import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';

describe('분포 표시 모델 글(distribution-view)', () => {
  test('숨은 요약은 공고 수·가운데·우리 점·범위 밖 건수를 문장으로 말한다', () => {
    expect(distributionSummary(SAMPLE_DISTRIBUTION)).toBe(
      '낙찰 공고 120건의 값을 그린 그래프예요. 낙찰 값 가운데는 하한선보다 0.045%p 높아요. ' +
        '우리 사업장이 넣은 값 3건도 함께 표시했어요. 그중 1건은 하한선 아래예요. ' +
        '하한선보다 0.300%p 넘게 높은 공고 4건은 그래프에 담지 않았어요.'
    );
  });

  test('축 왼쪽 끝보다 아래로 넣은 내 값은 맨 왼쪽에 모아 그린다고 말하고, 없으면 글이 없다', () => {
    const axis = { minPp: '-0.05', maxPp: '0.3', ticksPp: ['0', '0.1', '0.2', '0.3'] };
    const mark = (gapPp: string) => ({ gapPp, businessName: '한빛미트', dateText: '12-03', won: false });
    expect(
      foldedNote({ ...SAMPLE_DISTRIBUTION, axis, marks: [mark('-0.2'), mark('-0.06'), mark('-0.01')] })
    ).toBe('하한선보다 0.05%p 넘게 아래로 넣은 값 2건은 맨 왼쪽에 모아 그려요.');
    expect(foldedNote({ ...SAMPLE_DISTRIBUTION, axis, marks: [mark('-0.01')] })).toBeNull();
  });

  test('가운데가 하한선 아래면 낮다고 말한다', () => {
    expect(distributionSummary({ ...SAMPLE_DISTRIBUTION, medianPp: '-0.01', marks: [] })).toContain(
      '하한선보다 0.010%p 낮아요.'
    );
  });

  test('범위 밖 글은 부호 없이 높다고 말한다', () => {
    expect(overflowNote(SAMPLE_DISTRIBUTION)).toBe(
      '하한선보다 0.300%p 넘게 높은 공고 4건은 그래프에 담지 않았어요.'
    );
  });

  test('넘은 공고가 없으면 범위 밖 글을 두지 않는다', () => {
    expect(overflowNote({ ...SAMPLE_DISTRIBUTION, overflowCount: 0 })).toBeNull();
  });

  test('막대 팁은 구간과 공고 수·몫 두 줄이다', () => {
    expect(binTip({ fromPp: '0.04', toPp: '0.05', count: 12 }, 120)).toEqual({
      title: '하한선보다 0.040~0.050%p 위',
      detail: '공고 12건 (전체의 10%)'
    });
    expect(medianLabel('0.0451')).toBe('가운데 +0.045%p');
  });

  test('내 점 팁은 사업장·하한선과의 차·개찰일·낙찰을 줄마다 말한다', () => {
    expect(markTip(SAMPLE_DISTRIBUTION.marks[0]!, 1)).toEqual({
      title: '한빛미트 내 값',
      lines: ['하한선보다 0.032%p 높아요', '11-04 개찰', '낙찰됐어요']
    });
  });

  test('하한선 아래 내 점은 낮다고 말하고 겹친 점 수를 덧붙인다', () => {
    expect(markTip(SAMPLE_DISTRIBUTION.marks[2]!, 3).lines).toEqual([
      '하한선보다 0.012%p 낮아요',
      '12-02 개찰',
      '같은 자리에 값 3개가 겹쳤어요'
    ]);
  });
});
