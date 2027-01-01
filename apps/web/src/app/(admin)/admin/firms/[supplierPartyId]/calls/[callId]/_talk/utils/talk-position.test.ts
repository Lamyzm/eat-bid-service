import { describe, expect, test } from 'bun:test';

import { callScript } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { speechAt, TALK_START } from './talk-position';

describe('대본에서 읽는 자리', () => {
  test('첫 차례부터 읽는다', () => {
    expect(speechAt(callScript, TALK_START)).toEqual({
      kind: 'step',
      heading: '1. 첫 차례',
      text: '지어낸 첫 글 {번호 출처}',
      last: false
    });
  });

  test('마지막 차례를 안다', () => {
    expect(speechAt(callScript, { step: 1, reply: null })).toMatchObject({ last: true });
  });

  test('답하는 동안에도 돌아갈 차례를 안다', () => {
    expect(speechAt(callScript, { step: 1, reply: 1 })).toEqual({
      kind: 'reply',
      heading: '지어낸 말 둘',
      text: '지어낸 답 둘',
      result: 'refused',
      back: 2
    });
  });

  test('대본이 짧아져 그 자리가 없으면 첫 차례를 읽는다', () => {
    expect(speechAt(callScript, { step: 5, reply: 9 })).toMatchObject({ heading: '1. 첫 차례' });
  });
});
