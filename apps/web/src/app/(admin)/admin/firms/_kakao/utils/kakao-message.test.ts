import { describe, expect, test } from 'bun:test';

import { kakaoMessage, messageText } from './kakao-message';

const TOKEN = 'a'.repeat(26);
const ORIGIN = 'https://example.test';

const textOf = (
  input: Partial<Parameters<typeof kakaoMessage>[0]> & {
    readonly picks: { readonly record: boolean; readonly manual: boolean };
  }
) => {
  const message = kakaoMessage({
    firmLabel: '예시푸드',
    origin: ORIGIN,
    recordToken: TOKEN,
    ...input
  });
  return message === null ? null : messageText(message).split('\n');
};

describe('카톡으로 보낼 글', () => {
  test('둘을 고르면 인사와 함께 기록과 설명서의 주소를 한 줄씩 적는다', () => {
    expect(textOf({ picks: { record: true, manual: true } })).toEqual([
      '예시푸드 대표님, 안녕하세요. eatbid입니다.',
      '투찰 기록과 사용 설명서를 보내드려요.',
      `투찰 기록 ${ORIGIN}/r/${TOKEN}`,
      `사용 설명서 ${ORIGIN}/help`
    ]);
  });

  test('하나만 고르면 그것만 말하고 그 주소만 적는다', () => {
    expect(textOf({ picks: { record: true, manual: false } })?.slice(1)).toEqual([
      '투찰 기록을 보내드려요.',
      `투찰 기록 ${ORIGIN}/r/${TOKEN}`
    ]);
    expect(textOf({ picks: { record: false, manual: true } })?.slice(1)).toEqual([
      '사용 설명서를 보내드려요.',
      `사용 설명서 ${ORIGIN}/help`
    ]);
  });

  test('아무것도 고르지 않으면 보낼 글이 없다', () => {
    expect(textOf({ picks: { record: false, manual: false } })).toBeNull();
  });

  test('상호를 모르면 이름 없이 인사한다', () => {
    expect(textOf({ firmLabel: null, picks: { record: true, manual: true } })?.[0]).toBe(
      '대표님, 안녕하세요. eatbid입니다.'
    );
  });

  test('링크를 만들기 전에는 주소 끝을 비워 둔다', () => {
    expect(textOf({ recordToken: null, picks: { record: true, manual: false } })?.at(-1)).toBe(
      `투찰 기록 ${ORIGIN}/r/…`
    );
  });
});
