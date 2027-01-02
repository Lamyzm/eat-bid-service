import { describe, expect, test } from 'bun:test';

import { callScript } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { callStage } from './call-stage';

describe('통화 화면의 왼쪽 칸', () => {
  test('대본이 있으면 대본을, 없으면 대본이 없다고 보인다', () => {
    expect(callStage('talk', callScript)).toEqual({ kind: 'talk', script: callScript });
    expect(callStage('talk', null)).toEqual({ kind: 'no-script' });
  });

  test('통화 끝을 누르면 대본이 없어도 결과를 적는다', () => {
    expect(callStage('result', callScript)).toEqual({ kind: 'result' });
    expect(callStage('result', null)).toEqual({ kind: 'result' });
  });
});
