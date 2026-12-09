import { describe, expect, test } from 'bun:test';

import { bankDraft, bankFieldsOf, bankLineText, phoneDraft } from './contact-form';

describe('운영 설정 칸 판정', () => {
  test('전화번호는 비면 지우고, 하이픈 없이 적어도 맞춘다', () => {
    expect(phoneDraft('  ')).toEqual({ kind: 'empty' });
    expect(phoneDraft('01012345678')).toEqual({ kind: 'valid', value: '010-1234-5678' });
    expect(phoneDraft('010-1234')).toEqual({ kind: 'invalid' });
  });

  test('계좌는 세 칸이 다 비면 지우고, 일부만 적으면 빈 칸마다 글을 단다', () => {
    expect(bankDraft({ bankName: '', accountNumber: ' ', accountHolder: '' })).toEqual({
      kind: 'empty'
    });
    expect(bankDraft({ bankName: '농협', accountNumber: '', accountHolder: '' })).toEqual({
      kind: 'invalid',
      errors: { accountNumber: '계좌번호를 적어 주세요.', accountHolder: '예금주를 적어 주세요.' }
    });
  });

  test('계좌번호 꼴이 틀리면 그 칸에만 글을 달고, 맞으면 다듬은 값을 낸다', () => {
    expect(
      bankDraft({ bankName: '농협', accountNumber: '301 0000', accountHolder: 'eatbid' })
    ).toEqual({ kind: 'invalid', errors: { accountNumber: '계좌번호는 숫자와 -만 적어 주세요.' } });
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
});
