import { describe, expect, test } from 'bun:test';

import { noticeSubject } from './notice-subject';

const organization = { label: '가온중학교' };

describe('공고가 무엇인지 말하는 한마디', () => {
  test('품목이 있으면 품목만 말하고 띄운 쉼표를 붙인다', () => {
    expect(noticeSubject({ organization, itemLabel: '육류 , 수산물', title: '12월 구매' })).toEqual(
      {
        kind: 'item',
        text: '육류, 수산물'
      }
    );
  });

  test('품목이 없으면 학교 이름을 뺀 제목을 말한다', () => {
    const title = '가온중학교 12월 급식용 식재료 구매(가온중학교)';
    expect(noticeSubject({ organization, itemLabel: null, title })).toEqual({
      kind: 'title',
      text: '12월 급식용 식재료 구매'
    });
    expect(noticeSubject({ organization, itemLabel: null, title: '가온중학교' }).text).toBe(
      '가온중학교'
    );
  });

  test('품목도 제목도 없으면 품목이 없다고 말한다', () => {
    expect(noticeSubject({ organization, itemLabel: null, title: null }).text).toBe('품목 미표시');
  });
});
