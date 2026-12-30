import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { terminationCommandOf, type TerminationValues } from './present-termination';

const filled: TerminationValues = {
  point: { choice: 'now', on: null },
  reason: 'refund',
  memo: '',
  confirm: ' 42 '
};

describe('계정 끄기 폼 값', () => {
  test('때와 사유를 고르고 고객 번호를 그대로 적으면 명령을 만든다', () => {
    expect(terminationCommandOf(filled, '42')).toEqual({
      confirmWorkspaceId: '42',
      point: { kind: 'now' },
      reason: 'refund'
    });
  });

  test('날짜 고르기는 고른 날을 보내고, 날을 고르지 않았으면 명령이 없다', () => {
    const on = Temporal.PlainDate.from('2027-01-15');
    const picked = terminationCommandOf({ ...filled, point: { choice: 'on', on } }, '42');
    expect(picked?.point).toEqual({ kind: 'on', expiresOn: '2027-01-15' });
    expect(terminationCommandOf({ ...filled, point: { choice: 'on', on: null } }, '42')).toBeNull();
  });

  test('사유가 없거나, 기타인데 메모가 없거나, 고객 번호가 다르면 명령이 없다', () => {
    expect(terminationCommandOf({ ...filled, reason: null }, '42')).toBeNull();
    expect(terminationCommandOf({ ...filled, reason: 'other', memo: '  ' }, '42')).toBeNull();
    expect(terminationCommandOf({ ...filled, confirm: '43' }, '42')).toBeNull();
  });
});
