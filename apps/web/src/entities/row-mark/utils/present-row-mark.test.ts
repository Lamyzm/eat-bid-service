import { describe, expect, test } from 'bun:test';

import { presentRowMark, type RowMarkKind } from './present-row-mark';

describe('줄 앞 모양 매핑', () => {
  test('기다리는 상태(계산 전·명단 나오기 전·개찰 전)는 모두 점선 원이고 숨은 낱말은 상태 이름이다', () => {
    expect(presentRowMark('value-pending')).toEqual({ shape: 'pending', label: '계산 전' });
    expect(presentRowMark('roster-waiting')).toEqual({ shape: 'pending', label: '명단 나오기 전' });
    expect(presentRowMark('before-opening')).toEqual({ shape: 'pending', label: '개찰 전' });
  });

  test('답이 없는 상태(값 없음·유찰·결과 모름)는 모두 막대 원이다', () => {
    expect(presentRowMark('no-value')).toEqual({ shape: 'none', label: '값 없음' });
    expect(presentRowMark('failed')).toEqual({ shape: 'none', label: '유찰' });
    expect(presentRowMark('result-unknown')).toEqual({ shape: 'none', label: '결과 모름' });
  });

  test('체크 꼴(win)은 내 사업장 낙찰 하나만 쓴다', () => {
    const kinds: RowMarkKind[] = [
      'value-ready',
      'entered',
      'value-pending',
      'roster-waiting',
      'before-opening',
      'no-value',
      'failed',
      'result-unknown',
      'above-floor',
      'under-floor',
      'my-win'
    ];
    expect(kinds.filter((kind) => presentRowMark(kind).shape === 'win')).toEqual(['my-win']);
    expect(new Set(kinds.map((kind) => presentRowMark(kind).shape)).size).toBe(7);
  });
});
