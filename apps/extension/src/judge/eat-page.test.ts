import { describe, expect, test } from 'bun:test';

import { formatBusinessNumber, parseEatPageReading, readingFromTexts, sameReading } from './eat-page';

describe('eaT 화면 글자 읽기', () => {
  test('공고번호와 로그인 업체를 꼴대로 읽고 사업자번호의 하이픈을 걷는다', () => {
    expect(readingFromTexts({ bidNumber: ' E261204-702470-0 ', firmName: ' 청솔푸드 ', businessNumber: '900-00-00016' }))
      .toEqual({ bidNo: 'E261204-702470-0', firm: { businessNumber: '9000000016', name: '청솔푸드' } });
  });

  test('꼴이 어긋나면 고쳐 맞추지 않고 못 읽은 것으로 둔다', () => {
    expect(readingFromTexts({ bidNumber: '공고번호-차수', firmName: '청솔푸드', businessNumber: '900-00-0001' }))
      .toEqual({ bidNo: null, firm: null });
    expect(readingFromTexts({ bidNumber: null, firmName: null, businessNumber: null })).toEqual({ bidNo: null, firm: null });
  });

  test('이름을 못 읽어도 사업자번호가 있으면 로그인 업체로 본다', () => {
    expect(readingFromTexts({ bidNumber: null, firmName: '  ', businessNumber: '9000000016' }).firm)
      .toEqual({ businessNumber: '9000000016', name: null });
  });

  test('같은 읽기인지는 공고번호·사업자번호·이름이 모두 같을 때다', () => {
    const reading = { bidNo: 'E261204-702470-0', firm: { businessNumber: '9000000016', name: '청솔푸드' } };
    expect(sameReading(reading, { ...reading })).toBe(true);
    expect(sameReading(reading, { ...reading, firm: { businessNumber: '9000000035', name: '청솔푸드' } })).toBe(false);
    expect(sameReading(reading, { ...reading, bidNo: null })).toBe(false);
  });
});

describe('content script에서 건너온 읽기 확인', () => {
  test('모양이 맞으면 그대로 받는다', () => {
    const reading = { bidNo: 'E261204-702470-0', firm: { businessNumber: '9000000016', name: '청솔푸드' } };
    expect(parseEatPageReading(reading)).toEqual(reading);
    expect(parseEatPageReading({ bidNo: null, firm: null })).toEqual({ bidNo: null, firm: null });
  });

  test('모양이 어긋나면 읽지 못한 것으로 본다', () => {
    expect(parseEatPageReading(null)).toBeNull();
    expect(parseEatPageReading('E261204-702470-0')).toBeNull();
    expect(parseEatPageReading({ bidNo: 'E2612', firm: null })).toBeNull();
    expect(parseEatPageReading({ bidNo: null, firm: { businessNumber: '900-00-00016', name: null } })).toBeNull();
    expect(parseEatPageReading({ bidNo: null })).toBeNull();
  });

  test('사업자번호는 사람이 읽는 꼴로 보인다', () => {
    expect(formatBusinessNumber('1234567890')).toBe('123-45-67890');
    expect(formatBusinessNumber('12345')).toBe('12345');
  });
});
