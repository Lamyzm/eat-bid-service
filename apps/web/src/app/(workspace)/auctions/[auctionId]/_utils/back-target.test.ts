import { describe, expect, test } from 'bun:test';

import { openedFrom, stepsBack } from './back-target';

const at = (path: string) => `https://web.test${path}`;

describe('공고 상세에서 돌아갈 자리', () => {
  test('바로 앞이 다른 화면이면 한 칸 뒤다', () => {
    expect(stepsBack([at('/home'), at('/auctions/7')], 1)).toBe(1);
  });

  test('상세에서 칸을 펼치고 사업장을 바꾼 기록은 건너뛰어 들어온 화면으로 간다', () => {
    const urls = [at('/results?f=won'), at('/auctions/7'), at('/auctions/7?open=past')];
    expect(stepsBack(urls, 2)).toBe(2);
  });

  test('다른 공고에서 넘어왔으면 그 공고가 들어온 화면이다', () => {
    expect(stepsBack([at('/home'), at('/auctions/7'), at('/auctions/8?open=past')], 2)).toBe(1);
  });

  test('앞 기록이 없거나 모두 이 공고면 돌아갈 기록이 없다', () => {
    expect(stepsBack([at('/auctions/7')], 0)).toBeNull();
    expect(stepsBack([at('/auctions/7'), at('/auctions/7?open=past')], 1)).toBeNull();
    expect(stepsBack([], -1)).toBeNull();
  });

  test('로그인을 거쳐 들어왔으면 로그인 화면을 건너뛰고 그 앞의 화면으로 간다', () => {
    const login = at('/login?next=%2Fauctions%2F7');
    expect(stepsBack([at('/home'), login, at('/auctions/7')], 2)).toBe(2);
    expect(stepsBack([at('/home'), at('/auctions/7'), login, at('/auctions/7')], 3)).toBe(3);
    expect(stepsBack([login, at('/auctions/7')], 1)).toBeNull();
  });

  test('주소를 숨긴 앞 기록은 다른 화면으로 본다', () => {
    expect(stepsBack([null, at('/auctions/7'), at('/auctions/7?open=past')], 2)).toBe(2);
  });

  test('새 탭으로 연 상세는 연 화면이 홈·결과·전국 개찰·넣을 공고일 때만 그 화면을 안다', () => {
    const origin = 'https://web.test';
    expect(openedFrom(at('/home'), origin)).toBe('/home');
    expect(openedFrom(at('/results?f=won'), origin)).toBe('/results');
    expect(openedFrom(at('/openings?day=2026-12-21'), origin)).toBe('/openings');
    expect(openedFrom(at('/login'), origin)).toBeNull();
    expect(openedFrom('https://other.test/home', origin)).toBeNull();
    expect(openedFrom('', origin)).toBeNull();
  });
});
