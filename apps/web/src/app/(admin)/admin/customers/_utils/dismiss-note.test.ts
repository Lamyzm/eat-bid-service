import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { DismissNewCustomerResult } from '@/api/operator';

import { dismissNoteOf, dismissNoteText } from './dismiss-note';

const today = Temporal.PlainDate.from('2026-12-12');
const dismissed = (at: string) =>
  ({
    kind: 'dismissed',
    response: { newCustomer: { state: 'dismissed', dismissedAt: at } }
  }) as unknown as DismissNewCustomerResult;

describe('새 고객에서 빼기 자리의 남길 글', () => {
  test('방금 받은 답의 뺀 시각이 화면이 읽어 둔 시각보다 앞선다', () => {
    expect(dismissNoteOf(dismissed('2026-12-12T01:00:00Z'), '2026-12-10T03:00:00Z')).toEqual({
      kind: 'dismissed',
      at: '2026-12-12T01:00:00Z'
    });
  });

  test('답이 없으면 읽어 둔 시각을, 둘 다 없으면 남길 글이 없다', () => {
    expect(dismissNoteOf(undefined, '2026-12-10T03:00:00Z')).toEqual({
      kind: 'dismissed',
      at: '2026-12-10T03:00:00Z'
    });
    expect(dismissNoteOf(undefined, null)).toBeNull();
  });

  test('그 사이 새 고객이 아니게 되었으면 그렇다고 말한다', () => {
    expect(dismissNoteOf({ kind: 'not-new' }, null)).toEqual({ kind: 'not-new' });
    expect(dismissNoteText({ kind: 'not-new' }, today)).toBe('이미 새 고객에서 빠졌어요');
  });

  test('뺀 날은 KST 날짜로 올해면 연도 없이 쓴다', () => {
    expect(dismissNoteText({ kind: 'dismissed', at: '2026-12-09T16:00:00Z' }, today)).toBe(
      '확인함 · 12-10'
    );
  });
});
