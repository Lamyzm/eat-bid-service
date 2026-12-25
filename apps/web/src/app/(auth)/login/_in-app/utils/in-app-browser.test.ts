import { describe, expect, test } from 'bun:test';

import { inAppExit } from './in-app-browser';

const LOGIN = 'https://eatbid.test/login?next=%2Fwork';
const KAKAO_OPENS =
  'kakaotalk://web/openExternal?url=https%3A%2F%2Featbid.test%2Flogin%3Fnext%3D%252Fwork';

const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; SM-S931N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

describe('앱 안의 브라우저에서 나갈 길', () => {
  test.each([
    ['안드로이드 카카오톡', `${ANDROID} KAKAOTALK/25.9.1 (INAPP)`, KAKAO_OPENS, '크롬'],
    ['아이폰 카카오톡', `${IPHONE} KAKAOTALK/25.9.1 (INAPP)`, KAKAO_OPENS, '사파리'],
    ['안드로이드 네이버', `${ANDROID} NAVER(inapp; search; 2000; 12.14.0)`, null, '크롬'],
    ['아이폰 네이버', `${IPHONE} NAVER(inapp; search; 2000; 12.14.0; 16PRO)`, null, '사파리'],
    ['아이폰 인스타그램', `${IPHONE} Instagram 390.0.0.0 (iPhone17,1; iOS 18_6)`, null, '사파리'],
    [
      '아이패드 네이버',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 NAVER(inapp; search; 2000; 12.14.0)',
      null,
      '사파리'
    ],
    ['이름을 적지 않는 안드로이드 앱', ANDROID, null, '크롬']
  ] as const)(
    '%s에서 열 브라우저와 바깥을 부르는 주소를 정한다',
    (_, userAgent, opens, browser) => {
      expect(inAppExit(userAgent, LOGIN)).toEqual({ browser, address: LOGIN, opens });
    }
  );

  test.each([
    [
      '안드로이드 크롬',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
    ],
    [
      '삼성 인터넷',
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36'
    ],
    [
      '아이폰 사파리',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
    ],
    [
      '윈도우 크롬',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
    ]
  ])('%s은 보통 브라우저다', (_, userAgent) => {
    expect(inAppExit(userAgent, LOGIN)).toBeNull();
  });
});
