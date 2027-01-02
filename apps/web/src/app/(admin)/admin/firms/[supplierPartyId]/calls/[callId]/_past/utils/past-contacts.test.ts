import { describe, expect, test } from 'bun:test';

import type { OperatorNote } from '@/api/operator';
import { callSheet, endedCall, OTHER } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { pastContacts } from './past-contacts';

const note = (noteId: string, writtenAt: string): OperatorNote => ({
  noteId,
  channel: 'message',
  body: `지어낸 글 ${noteId}`,
  writtenAt,
  writtenByPrincipalId: OTHER,
  followUp: { changed: false }
});

describe('지난 연락', () => {
  test('통화와 따로 남긴 기록을 늦은 것부터 잇는다', () => {
    const sheet = callSheet({}, { calls: [endedCall('3', { endedAt: '2027-01-02T03:00:00Z' })] });
    const rows = pastContacts(
      sheet,
      [note('1', '2027-01-04T03:00:00Z'), note('2', '2026-12-20T03:00:00Z')],
      '9'
    );
    expect(rows.map(({ key }) => key)).toEqual(['note-1', 'call-3', 'note-2']);
    expect(rows[0]).toMatchObject({ day: '어제', what: '문자·카톡', who: '담당자 2' });
    expect(rows[1]).toMatchObject({ what: '안 받음', who: '담당자 1' });
  });

  test('통화에서 적은 메모는 그 통화에 붙이고 따로 적지 않는다', () => {
    const sheet = callSheet(
      {},
      { calls: [endedCall('3', { noteId: '1', result: 'later', difficulties: ['time'] })] }
    );
    const rows = pastContacts(sheet, [note('1', '2027-01-02T03:00:00Z')], '9');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      what: '나중에 다시',
      difficulties: '투찰에 드는 시간',
      memo: '지어낸 글 1'
    });
  });

  test('지금 통화는 지난 연락이 아니다', () => {
    const sheet = callSheet({}, { calls: [endedCall('9', { result: null })] });
    expect(pastContacts(sheet, [], '9')).toEqual([]);
  });
});
