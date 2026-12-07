import { describe, expect, test } from 'bun:test';

import { formatBusinessNumber, parseEatPageReading, readingFromState, sameReading, screenOf } from './eat-page';
import { EMPTY_EAT_PAGE_STATE, parseEatPageState, type EatPageState } from './eat-page-state';

const BID_SCREEN: EatPageState = {
  ...EMPTY_EAT_PAGE_STATE,
  screenUrl: 'ep::tm/EPTM300M02.xfdl',
  bidNumber: ' E261204-702470-0 ',
  signedInFirmCode: '900016',
  signedInFirmName: '청솔푸드',
  detailFirmName: ' 청솔푸드 ',
  businessNumber: '9000000016',
  bidAbleYn: 'Y',
  bidLimitReason: '',
};

describe('eaT 화면 종류 가르기', () => {
  test('폼 주소의 마지막 이름으로 입찰 화면과 보기 전용 화면을 가른다', () => {
    expect(screenOf('ep::tm/EPTM300M02.xfdl')).toBe('bid');
    expect(screenOf('ep::tm/EPTM301M02.xfdl')).toBe('view-only');
    expect(screenOf('ep::tm/EPTM300M01.xfdl')).toBeNull();
    expect(screenOf(null)).toBeNull();
  });
});

describe('eaT 페이지 상태 읽기', () => {
  test('입찰 화면에서 공고번호·사업자번호·판정을 꼴대로 읽고 업체 이름은 상세 데이터에서 쓴다', () => {
    expect(readingFromState(BID_SCREEN)).toEqual({
      screen: 'bid',
      bidNo: 'E261204-702470-0',
      firm: { businessNumber: '9000000016', name: '청솔푸드' },
      ability: { able: true },
      amount: { baseAmount: null, field: null },
      submission: { kind: 'none' },
    });
  });

  test('넣을 수 없다는 판정은 사유와 함께 읽는다', () => {
    expect(readingFromState({ ...BID_SCREEN, bidAbleYn: 'N', bidLimitReason: '마감된 공고' }).ability)
      .toEqual({ able: false, reason: '마감된 공고' });
    expect(readingFromState({ ...BID_SCREEN, bidAbleYn: 'N', bidLimitReason: '  ' }).ability).toEqual({ able: false, reason: null });
    expect(readingFromState({ ...BID_SCREEN, bidAbleYn: '?' }).ability).toBeNull();
  });

  test('목록 화면에서는 로그인 업체 이름만 읽고 상세 칸의 값은 믿지 않는다', () => {
    expect(readingFromState({ ...BID_SCREEN, screenUrl: 'ep::tm/EPTM300M01.xfdl', signedInFirmName: '청솔푸드(전역)' })).toEqual({
      screen: null,
      bidNo: null,
      firm: { businessNumber: null, name: '청솔푸드(전역)' },
      ability: null,
      amount: null,
      submission: null,
    });
  });

  test('eaT 업체 코드가 없으면 로그인하지 않은 것으로 본다', () => {
    expect(readingFromState({ ...BID_SCREEN, signedInFirmCode: '' }).firm).toBeNull();
    expect(readingFromState(EMPTY_EAT_PAGE_STATE)).toEqual({ screen: null, bidNo: null, firm: null, ability: null, amount: null, submission: null });
  });

  test('꼴이 어긋나면 고쳐 맞추지 않고 못 읽은 것으로 둔다', () => {
    const reading = readingFromState({ ...BID_SCREEN, bidNumber: '공고번호-차수', businessNumber: '900000001' });
    expect(reading.bidNo).toBeNull();
    expect(reading.firm).toEqual({ businessNumber: null, name: '청솔푸드' });
  });

  test('페이지에서 건너온 상태는 모든 칸이 문자열이나 null일 때만 받는다', () => {
    expect(parseEatPageState(BID_SCREEN)).toEqual(BID_SCREEN);
    expect(parseEatPageState({ ...BID_SCREEN, businessNumber: 9000000016 })).toBeNull();
    expect(parseEatPageState({ screenUrl: null })).toBeNull();
    expect(parseEatPageState('state')).toBeNull();
  });

  test('같은 읽기인지는 화면·공고번호·업체·판정이 모두 같을 때다', () => {
    const reading = readingFromState(BID_SCREEN);
    expect(sameReading(reading, readingFromState({ ...BID_SCREEN }))).toBe(true);
    expect(sameReading(reading, readingFromState({ ...BID_SCREEN, businessNumber: '9000000035' }))).toBe(false);
    expect(sameReading(reading, readingFromState({ ...BID_SCREEN, screenUrl: 'ep::tm/EPTM301M02.xfdl' }))).toBe(false);
    expect(sameReading(reading, readingFromState({ ...BID_SCREEN, bidAbleYn: 'N' }))).toBe(false);
    const closed = readingFromState({ ...BID_SCREEN, bidAbleYn: 'N', bidLimitReason: '가' });
    expect(sameReading(closed, readingFromState({ ...BID_SCREEN, bidAbleYn: 'N', bidLimitReason: '나' }))).toBe(false);
  });

  test('투찰 뒤 eaT가 넣은 금액을 보이면 다른 읽기다(관측을 다시 남긴다)', () => {
    const before = readingFromState(BID_SCREEN);
    const after = readingFromState({ ...BID_SCREEN, submittedAmount: '3532994' });
    expect(after.submission).toEqual({ kind: 'submitted', won: '3532994' });
    expect(sameReading(before, after)).toBe(false);
    expect(sameReading(after, readingFromState({ ...BID_SCREEN, submittedAmount: '3,532,994' }))).toBe(true);
  });
});

describe('content script에서 건너온 읽기 확인', () => {
  test('모양이 맞으면 그대로 받는다', () => {
    const reading = readingFromState(BID_SCREEN);
    expect(parseEatPageReading(reading)).toEqual(reading);
    const listed = { screen: null, bidNo: null, firm: { businessNumber: null, name: '청솔푸드' }, ability: null, amount: null, submission: null };
    expect(parseEatPageReading(listed)).toEqual(listed);
    const closed = { ...reading, ability: { able: false, reason: null } };
    expect(parseEatPageReading(closed)).toEqual(closed);
    const submitted = { ...reading, submission: { kind: 'submitted', won: '3532994' } } as const;
    expect(parseEatPageReading(submitted)).toEqual(submitted);
  });

  test('모양이 어긋나면 읽지 못한 것으로 본다', () => {
    const reading = readingFromState(BID_SCREEN);
    expect(parseEatPageReading(null)).toBeNull();
    expect(parseEatPageReading('E261204-702470-0')).toBeNull();
    expect(parseEatPageReading({ ...reading, bidNo: 'E2612' })).toBeNull();
    expect(parseEatPageReading({ ...reading, firm: { businessNumber: '900-00-00016', name: null } })).toBeNull();
    expect(parseEatPageReading({ ...reading, screen: 'list' })).toBeNull();
    expect(parseEatPageReading({ ...reading, ability: { able: 'Y' } })).toBeNull();
    expect(parseEatPageReading({ ...reading, submission: { kind: 'submitted', won: '0' } })).toBeNull();
    expect(parseEatPageReading({ ...reading, submission: { kind: 'submitted', won: 3532994 } })).toBeNull();
    const { submission: _dropped, ...withoutSubmission } = reading;
    expect(parseEatPageReading(withoutSubmission)).toBeNull();
    expect(parseEatPageReading({ bidNo: null })).toBeNull();
  });

  test('사업자번호는 사람이 읽는 꼴로 보인다', () => {
    expect(formatBusinessNumber('1234567890')).toBe('123-45-67890');
    expect(formatBusinessNumber('12345')).toBe('12345');
  });
});
