import { describe, expect, test } from 'bun:test';

import { noticeSubject } from './notice-subject';

const SCHOOL = '새봄초등학교';

describe('학교 이름 옆의 한마디', () => {
  test('품목이 있으면 품목이고, 원천의 띄운 쉼표를 읽기 좋게 고친다', () => {
    expect(
      noticeSubject({
        organization: SCHOOL,
        itemLabel: '농산물 , 수산물',
        title: '새봄초등학교 1월 식재료 구매'
      })
    ).toEqual({ kind: 'item', text: '농산물, 수산물', full: '농산물, 수산물' });
  });

  test('품목이 없으면 공고 제목이고, 제목 안의 학교 이름은 뺀다', () => {
    const titled = (title: string) =>
      noticeSubject({ organization: SCHOOL, itemLabel: null, title });
    expect(titled('새봄초등학교 1월 식재료 구매')).toEqual({
      kind: 'title',
      text: '1월 식재료 구매',
      full: '새봄초등학교 1월 식재료 구매'
    });
    expect(titled('[새봄초등학교] 1월 식재료 구매').text).toBe('1월 식재료 구매');
    expect(titled('1월 식재료(새봄초등학교) 구매').text).toBe('1월 식재료 구매');
    expect(titled('1월 식재료 구매').text).toBe('1월 식재료 구매');
  });

  test('제목이 품목처럼 읽혀도 품목으로 바꾸지 않고 제목 그대로 둔다', () => {
    expect(
      noticeSubject({ organization: SCHOOL, itemLabel: null, title: '육류(한우) 연간 단가 계약' })
    ).toMatchObject({ kind: 'title', text: '육류(한우) 연간 단가 계약' });
  });

  test('제목이 학교 이름뿐이면 비우지 않고, 학교 이름을 모르면 제목을 고치지 않는다', () => {
    expect(noticeSubject({ organization: SCHOOL, itemLabel: null, title: SCHOOL }).text).toBe(
      SCHOOL
    );
    expect(
      noticeSubject({ organization: null, itemLabel: null, title: '새봄초등학교 1월 구매' }).text
    ).toBe('새봄초등학교 1월 구매');
  });

  test('품목도 제목도 없으면 지어내지 않고 품목 미표시라고 말한다', () => {
    expect(noticeSubject({ organization: SCHOOL, itemLabel: null, title: null })).toMatchObject({
      kind: 'unknown',
      text: '품목 미표시'
    });
  });
});
