import { describe, expect, test } from 'bun:test';

import type { OperatorCallScriptRevision } from '@/api/operator-calls';

import { callScript } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { insertText, newerRevision, scriptDraft } from './script-draft';

const revision = (changeId: string): OperatorCallScriptRevision => ({
  changeId,
  script: callScript,
  changedAt: '2026-12-28T02:00:00Z',
  changedByPrincipalId: '1'
});

describe('고치는 중인 통화 대본', () => {
  test('처음 쓰는 대본은 빈 차례 하나로 시작한다', () => {
    expect(scriptDraft(null)).toEqual({ steps: [{ title: '', text: '' }], replies: [] });
  });

  test('쓰던 대본은 차례와 답을 그대로 옮긴다', () => {
    expect(scriptDraft(callScript)).toEqual(callScript);
  });

  test('빈자리는 고른 글을 갈아 끼우고, 이어 적을 자리를 그 뒤로 옮긴다', () => {
    expect(insertText('앞 지울글 뒤', { start: 2, end: 5 }, '{업체 이름}', 40)).toEqual({
      text: '앞 {업체 이름} 뒤',
      caret: 9
    });
  });

  test('넣어서 길이를 넘기면 넣지 않는다', () => {
    expect(insertText('가나다', { start: 3, end: 3 }, '{업체 이름}', 9)).toBeNull();
  });

  test('번호가 큰 대본이 나중에 저장한 것이다', () => {
    expect(newerRevision(revision('9'), revision('10'))?.changeId).toBe('10');
    expect(newerRevision(revision('10'), revision('9'))?.changeId).toBe('10');
    expect(newerRevision(null, revision('1'))?.changeId).toBe('1');
    expect(newerRevision(null, null)).toBeNull();
  });
});
