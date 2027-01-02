import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { OperatorNote } from '@/api/operator';

import { lastContactText, noteHeadFacts } from './present-note';

const today = Temporal.PlainDate.from('2026-12-10');
const note = (followUp: OperatorNote['followUp']): OperatorNote => ({
  noteId: '1',
  channel: 'phone',
  body: '값이 안 뜬다고 하심',
  writtenAt: '2026-12-10T05:20:00Z',
  writtenByPrincipalId: '7',
  followUp
});

describe('연락 기록 줄 글', () => {
  test('날을 바꾼 기록만 머리 글에 다시 연락할 날을 붙인다', () => {
    const head = (followUp: OperatorNote['followUp']) =>
      noteHeadFacts(note(followUp), today).join(' · ');
    expect(head({ changed: false })).not.toContain('다시 연락');
    expect(head({ changed: true, nextContactOn: '2026-12-12' })).toContain('다시 연락 12-12');
    expect(head({ changed: true, nextContactOn: null })).toContain('다시 연락 정하지 않음');
  });

  test('마지막 연락은 메모를 건너뛴 가장 최근 연락 줄의 한국 날짜와 연락 방법이고, 메모뿐이거나 없으면 null이다', () => {
    const memo: OperatorNote = { ...note({ changed: false }), noteId: '3', channel: 'memo' };
    const message: OperatorNote = {
      ...note({ changed: false }),
      noteId: '2',
      channel: 'message',
      writtenAt: '2026-12-08T05:20:00Z'
    };
    expect(lastContactText([memo, message, note({ changed: false })], today)).toBe(
      '12-08 · 문자·카톡'
    );
    expect(lastContactText([memo], today)).toBeNull();
    expect(lastContactText([], today)).toBeNull();
  });
});
