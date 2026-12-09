import { describe, expect, test } from 'bun:test';

import { bankDraft, bankFieldsOf, bankLineText, phoneDraft, savedAtText } from './contact-form';

describe('운영 설정 칸 판정', () => {
  test('전화번호는 비면 지우고, 하이픈 없이 적어도 맞춘다', () => {
    expect(phoneDraft('  ')).toEqual({ kind: 'empty' });
    expect(phoneDraft('01012345678')).toEqual({ kind: 'valid', value: '010-1234-5678' });
    expect(phoneDraft('010-1234')).toEqual({ kind: 'invalid' });
  });

  test('계좌는 세 칸이 다 있거나 다 비어야 저장한다', () => {
    expect(bankDraft({ bankName: '', accountNumber: ' ', accountHolder: '' })).toEqual({
      kind: 'empty'
    });
    expect(bankDraft({ bankName: '농협', accountNumber: '', accountHolder: '' })).toEqual({
      kind: 'partial'
    });
    expect(
      bankDraft({ bankName: '농협', accountNumber: '301 0000', accountHolder: 'eatbid' })
    ).toEqual({ kind: 'invalid' });
    expect(
      bankDraft({ bankName: ' 농협 ', accountNumber: '301-0000-0000-00', accountHolder: 'eatbid' })
    ).toEqual({
      kind: 'valid',
      value: { bankName: '농협', accountNumber: '301-0000-0000-00', accountHolder: 'eatbid' }
    });
  });

  test('저장된 계좌를 칸으로 펼치고 고객 쪽 줄과 같은 꼴로 미리 보인다', () => {
    const account = {
      bankName: '농협',
      accountNumber: '000-0000-0000-00',
      accountHolder: 'eatbid'
    };
    expect(bankFieldsOf(null)).toEqual({ bankName: '', accountNumber: '', accountHolder: '' });
    expect(bankFieldsOf(account)).toEqual(account);
    expect(bankLineText(account)).toBe('농협 000-0000-0000-00 · 예금주 eatbid');
  });

  test('저장 시각은 한국 시각으로 적는다', () => {
    expect(savedAtText('2026-12-09T04:05:00Z')).toBe('2026-12-09 13:05 저장');
  });
});
