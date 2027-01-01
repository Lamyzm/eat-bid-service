import { describe, expect, test } from 'bun:test';

import { callScript } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { speechAt, TALK_START, talkButtons } from './talk-position';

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

describe('글 아래에 선 단추들', () => {
  const steps = { ...callScript, steps: [...callScript.steps, ...callScript.steps] };
  const at = (step: number, reply: number | null = null) => talkButtons(steps, { step, reply });

  test('차례만 넘어가면 그대로다', () => {
    expect(at(1)).toBe(at(0));
  });

  test('마지막 차례에 닿거나 상대의 말에 답하면 달라진다', () => {
    expect(new Set([at(0), at(steps.steps.length - 1), at(0, 0), at(0, 1)]).size).toBe(4);
  });
});
