import { describe, expect, it } from 'bun:test';

import { HELP_SIGNS } from './help-groups';
import { helpArticles } from './help-guide';
import { findHelp, helpSearchTexts } from './help-search';

const texts = helpSearchTexts(helpArticles(null));
const first = (typed: string) => findHelp(texts, typed)[0];

describe('화면에 뜬 문구 찾기', () => {
  it('문구를 그대로 적으면 그 글이 맨 앞이다', () => {
    for (const { id, sign } of HELP_SIGNS) {
      if (sign === null) continue;
      expect([sign, first(sign)]).toEqual([sign, id]);
    }
  });

  it('자리에 따라 줄어 보이는 말로도 찾는다', () => {
    expect(first('계산 전')).toBe('value-not-yet');
    expect(first('지역 미정')).toBe('value-area-unset');
    expect(first('값 없음')).toBe('value-not-offered');
    expect(first('하한율 88% 공고는 값이 없어요')).toBe('value-not-offered');
  });

  it('띄어쓰기와 점과 대소문자가 달라도 찾는다', () => {
    expect(first('이용권없음')).toBe('value-pass-waiting');
    expect(first('EATBID 로그인이 필요해요.')).toBe('eatbid-sign-in');
  });

  it('날짜와 곳 수는 달라도 찾는다', () => {
    expect(first('03-15 만료')).toBe('value-pass-ending');
    expect(first('사업장 7곳은 확인 중이에요')).toBe('business-checking-some');
  });

  it('설치할 때 보는 단추 이름이면 확장 설치가 나온다', () => {
    for (const typed of ['확장 설치', 'Chrome에 추가', '압정', '퍼즐', '툴바에 고정'])
      expect([typed, findHelp(texts, typed).includes('install')]).toEqual([typed, true]);
  });

  it('문구에서 맞은 글이 본문에서 맞은 글보다 앞이다', () => {
    const found = findHelp(texts, '이용권');
    expect(found.indexOf('value-pass-waiting')).toBeLessThan(found.indexOf('cancel'));
  });

  it('빈 칸과 숫자만 적은 것, 없는 말에는 아무것도 내지 않는다', () => {
    for (const typed of ['', '   ', '123456789', '없는말'])
      expect(findHelp(texts, typed)).toEqual([]);
  });
});
