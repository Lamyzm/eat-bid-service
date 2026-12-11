import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { noteMatchHead, noteSnippet } from './note-match';

const today = Temporal.PlainDate.from('2026-12-11');
const text = (snippet: ReturnType<typeof noteSnippet>) =>
  `${snippet.before}${snippet.hit}${snippet.after}`;

describe('고객 목록 기록 조각', () => {
  test('걸린 말이 보이게 낱말 경계에서 앞뒤를 자르고 잘린 쪽에 말줄임을 붙인다', () => {
    const body =
      '지난주 통화 때 말씀하시길 다음 달부터 김철수 이름으로 입금하신다고 하셨고 영수증도 따로 부탁하심';
    const snippet = noteSnippet(body, '김철수');
    expect(snippet.hit).toBe('김철수');
    expect(snippet.before).toBe('…다음 달부터 ');
    expect(snippet.after.endsWith('…')).toBe(true);
    expect(text(snippet)).not.toMatch(/… | …/);
  });

  test('대소문자와 줄바꿈을 가리지 않고, 짧은 글은 그대로 둔다', () => {
    expect(noteSnippet('Kim\n입금', 'kim')).toEqual({ before: '', hit: 'Kim', after: ' 입금' });
  });

  test('겹친 공백도 같게 펴서 찾고, 못 찾으면 글 앞을 그대로 보인다', () => {
    expect(noteSnippet('김철수  이름 입금', '김철수  이름')).toEqual({
      before: '',
      hit: '김철수 이름',
      after: ' 입금'
    });
    expect(noteSnippet('입금 확인', '없는 말')).toEqual({
      before: '입금 확인',
      hit: '',
      after: ''
    });
  });

  test('머리는 연락 기록과 기록을 남긴 한국 날짜다', () => {
    expect(
      noteMatchHead(
        { noteId: '3', channel: 'phone', body: '입금', writtenAt: '2026-12-02T16:30:00Z' },
        today
      )
    ).toBe('연락 기록 12-03 · ');
  });
});
