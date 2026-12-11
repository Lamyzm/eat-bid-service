import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { noteMatchText, noteSnippet } from './note-match';

const today = Temporal.PlainDate.from('2026-12-11');

describe('고객 목록 기록 조각', () => {
  test('걸린 말이 보이게 앞뒤를 자르고 잘린 쪽에 말줄임을 붙인다', () => {
    const body =
      '지난주 통화 때 말씀하시길 다음 달부터 김철수 이름으로 입금하신다고 하셨고 영수증도 따로 부탁하심';
    const snippet = noteSnippet(body, '김철수');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet).toContain('김철수 이름으로');
    expect(snippet).not.toMatch(/… | …/);
  });

  test('대소문자와 줄바꿈을 가리지 않고, 짧은 글은 그대로 둔다', () => {
    expect(noteSnippet('Kim\n입금', 'kim')).toBe('Kim 입금');
  });

  test('줄은 연락 기록과 한국 날짜를 앞에 둔다', () => {
    expect(
      noteMatchText(
        {
          noteId: '3',
          channel: 'phone',
          body: '김철수 이름으로 입금',
          writtenAt: '2026-12-02T16:30:00Z'
        },
        '김철수',
        today
      )
    ).toBe('연락 기록 12-03 · 김철수 이름으로 입금');
  });
});
