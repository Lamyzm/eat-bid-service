import { describe, expect, it } from 'bun:test';

import { MANUAL_NOTES, MANUAL_STUCK } from './manual-notes';
import { MANUAL_INDEX, MANUAL_PARTS } from './manual-steps';

const STEPS = MANUAL_PARTS.flatMap(({ sections }) => sections.flatMap(({ steps }) => steps));

describe('사용 설명서의 차례', () => {
  it('번호는 1번부터 빠짐없이 차례대로 선다', () => {
    expect(STEPS.map(({ no }) => no)).toEqual(STEPS.map((_, index) => index + 1));
    expect(
      MANUAL_INDEX.flatMap(({ sections }) => sections.flatMap(({ numbers }) => numbers))
    ).toEqual(STEPS.map(({ no }) => no));
  });

  it('처음 하는 날의 누르는 일은 움직이는 그림이고 그 뒤는 사진이다', () => {
    expect(STEPS.filter((step) => 'scene' in step).map(({ no }) => no)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('다른 번호를 가리키는 글은 그 그림의 지금 번호를 말한다', () => {
    const door = STEPS.find((step) => 'scene' in step && step.scene === 'door');
    const open = STEPS.find((step) => 'photo' in step && step.photo === 'open');
    expect(open?.text).toContain(`${door?.no}번부터`);
  });

  it('바꾸지 못한 자리표나 짝이 안 맞는 단추 이름 표시가 글에 남지 않는다', () => {
    for (const { no, title, text, alt } of STEPS) {
      expect([no, /[{}]/.test(title + text + alt), alt.includes('*')]).toEqual([no, false, false]);
      for (const words of [title, text])
        expect([no, words.split('**').length % 2]).toEqual([no, 1]);
    }
  });
});

describe('설명서 끝의 두 칸', () => {
  it('화면에 뜬 글은 저마다 다른 도움말 글로 간다', () => {
    expect(new Set(MANUAL_STUCK.map(({ help }) => help)).size).toBe(MANUAL_STUCK.length);
    for (const { title } of MANUAL_STUCK) expect(title).not.toBe('');
  });

  it('알아 둘 점은 같은 사실을 두 번 적지 않는다', () => {
    expect(new Set(MANUAL_NOTES.map(({ fact }) => fact)).size).toBe(MANUAL_NOTES.length);
  });
});
