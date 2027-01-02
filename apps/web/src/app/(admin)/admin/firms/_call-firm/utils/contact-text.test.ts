import { describe, expect, test } from 'bun:test';

import { TODAY, callFirm } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { contactText } from './contact-text';

const text = (over: Parameters<typeof callFirm>[1]) => contactText(callFirm('1', over), TODAY);

describe('연락 상태 글', () => {
  test('연락한 적이 없으면 연락 전이다', () => {
    expect(text({})).toEqual({ tone: 'none', text: '연락 전' });
  });

  test('다시 연락할 날이 오늘이거나 지났으면 지난 연락보다 먼저 적는다', () => {
    const lastContact = {
      kind: 'call',
      result: 'later',
      at: '2027-01-02T02:00:00Z',
      principalId: '71'
    } as const;
    expect(text({ lastContact, nextContactOn: '2027-01-05' })).toEqual({
      tone: 'due',
      text: '오늘 다시 연락'
    });
    expect(text({ lastContact, nextContactOn: '2027-01-04' })).toEqual({
      tone: 'due',
      text: '다시 연락할 날이 지났어요'
    });
    expect(text({ lastContact, nextContactOn: '2027-01-06' })).toEqual({
      tone: 'plain',
      text: '1월 6일 다시 연락'
    });
  });

  test('마지막 연락은 KST 날짜와 통화 결과나 연락 방법으로 적는다', () => {
    const principalId = '71';
    expect(
      text({
        lastContact: { kind: 'call', result: 'no-answer', at: '2027-01-01T15:30:00Z', principalId }
      }).text
    ).toBe('1월 2일 안 받음');
    expect(
      text({
        lastContact: { kind: 'note', channel: 'message', at: '2026-12-30T01:00:00Z', principalId }
      }).text
    ).toBe('12월 30일 문자·카톡');
  });

  test('전화하지 않을 업체는 남은 날짜와 상관없이 그렇게 적는다', () => {
    expect(text({ declined: true, nextContactOn: '2027-01-04' }).text).toBe('전화하지 않을 업체');
  });
});
