import { describe, expect, test } from 'bun:test';

import { offerFace } from './offer-face';
import type { OfferState, OwnValue } from './own-value';

const offered = (percent: string, won: string): OfferState => ({
  kind: 'value',
  value: { percent, won }
});
const NONE: OfferState = { kind: 'none', byFloorRate: true };
const own = (offer: OfferState, entered: OwnValue['entered'] = null): OwnValue => ({
  entered,
  offer
});
const bid = (percent: string, won: string) => ({ percent, won });
const faceOf = (value: OwnValue, more: Partial<Parameters<typeof offerFace>[1]> = {}) =>
  offerFace(value, {
    isTinted: false,
    biddable: true,
    floorRate: '90',
    words: {
      offer: 'eatbid 추천',
      absent: {
        'outside-pass': '이용권 없음',
        'not-computed': '계산 전',
        'not-offered': '값 없음'
      }
    },
    ...more
  });

describe('고른 사업장의 큰 값', () => {
  test('넣지 않았으면 추천이 서고 복사하는 금액도 추천이다', () => {
    expect(faceOf(own(offered('90.839%', '5159656')))).toEqual({
      head: 'eatbid 추천',
      main: { kind: 'value', text: '90.839%', isOffer: false },
      amount: '5,159,656원',
      reason: null,
      copy: { digits: '5159656', text: '5,159,656원' },
      below: null
    });
  });

  test('다르게 넣었으면 넣은 값이 크게 서고 추천은 아래 줄에, 복사는 추천 금액이다', () => {
    expect(
      faceOf(own(offered('90.839%', '5159656'), bid('90.812%', '5158122')), { isTinted: true })
    ).toEqual({
      head: '넣은 값',
      main: { kind: 'value', text: '90.812%', isOffer: false },
      amount: '5,158,122원',
      reason: null,
      copy: { digits: '5159656', text: '5,159,656원' },
      below: { kind: 'offer', percent: '90.839%', amount: '5,159,656원' }
    });
  });

  test('추천대로 넣어 금액이 같으면 끝자리가 달라도 같은 값이다', () => {
    const face = faceOf(own(offered('90.839%', '5159656'), bid('90.840%', '5159656')));
    expect(face.below).toEqual({ kind: 'note', text: '추천과 같은 값' });
  });

  test('하한율 때문에 값이 없는 공고는 까닭을 적고, 넣었으면 넣은 값 아래에 적는다', () => {
    const empty = faceOf(own(NONE), { floorRate: '88' });
    expect(empty).toMatchObject({
      main: { kind: 'word', text: '값 없음' },
      reason: '하한율 88% 공고는 값이 없어요',
      copy: null
    });
    const entered = faceOf(own(NONE, bid('88.204%', '1000')), { floorRate: '88' });
    expect(entered).toMatchObject({
      main: { kind: 'value', text: '88.204%' },
      reason: null,
      below: { kind: 'note', text: '하한율 88% 공고는 값이 없어요' }
    });
  });

  test('이용권이 없거나 계산 전이면 그 말이 서고, 넣은 값이 있으면 아래 줄이 말한다', () => {
    expect(faceOf(own({ kind: 'locked' })).main).toEqual({
      kind: 'word',
      text: '이용권 없음'
    });
    expect(faceOf(own({ kind: 'not-computed' })).main).toEqual({
      kind: 'word',
      text: '계산 전'
    });
    expect(faceOf(own({ kind: 'locked' }, bid('90.100%', '1000'))).below).toEqual({
      kind: 'note',
      text: '이용권이 있으면 추천을 볼 수 있어요'
    });
    expect(faceOf(own({ kind: 'not-computed' }, bid('90.100%', '1000'))).below).toEqual({
      kind: 'note',
      text: '추천은 아직 계산 전이에요'
    });
  });

  test('이용권 안내가 있는 화면은 이용권이 없는 값만 흐린 그림으로 세운다', () => {
    const blursLocked = true;
    expect(faceOf(own({ kind: 'locked' }), { blursLocked }).main).toEqual({
      kind: 'locked',
      text: '이용권 없음'
    });
    expect(faceOf(own({ kind: 'not-computed' }), { blursLocked }).main.kind).toBe('word');
    expect(faceOf(own({ kind: 'locked' }, bid('90.100%', '1000')), { blursLocked }).main).toEqual({
      kind: 'value',
      text: '90.100%',
      isOffer: false
    });
  });

  test('마감이 지났으면 복사를 두지 않는다', () => {
    expect(faceOf(own(offered('90.100%', '1000')), { biddable: false }).copy).toBeNull();
  });

  test('넣은 것은 확인했지만 금액을 모르면 추천을 넣은 값처럼 세우지 않는다', () => {
    expect(
      faceOf(own(offered('90.839%', '5159656'), { percent: null, won: null }), { isTinted: true })
    ).toEqual({
      head: '넣은 값',
      main: { kind: 'word', text: '넣음' },
      amount: '넣은 금액 모름',
      reason: null,
      copy: { digits: '5159656', text: '5,159,656원' },
      below: { kind: 'offer', percent: '90.839%', amount: '5,159,656원' }
    });
  });
});
