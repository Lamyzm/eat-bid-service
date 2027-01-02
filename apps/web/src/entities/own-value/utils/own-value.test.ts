import { describe, expect, test } from 'bun:test';

import { offerNote, ownFace, type OfferState } from './own-value';

const offer = (percent: string, won: string): OfferState => ({
  kind: 'value',
  value: { percent, won }
});
const COPY = { digits: '5159656', text: '5,159,656원' };

describe('한 사업장이 한 공고에서 보일 값', () => {
  test('넣지 않았으면 추천이 서고 그 금액을 복사한다', () => {
    expect(ownFace({ entered: null, offer: offer('90.839%', '5159656') }, true)).toEqual({
      isEntered: false,
      main: { kind: 'value', percent: '90.839%' },
      amount: '5,159,656원',
      other: null,
      isSame: false,
      copy: COPY
    });
  });

  test('다르게 넣었으면 넣은 값이 앞에 서고, 추천은 곁에 남아 그 금액을 복사한다', () => {
    expect(
      ownFace(
        { entered: { percent: '90.812%', won: '5158122' }, offer: offer('90.839%', '5159656') },
        true
      )
    ).toEqual({
      isEntered: true,
      main: { kind: 'value', percent: '90.812%' },
      amount: '5,158,122원',
      other: { percent: '90.839%', amount: '5,159,656원' },
      isSame: false,
      copy: COPY
    });
  });

  test('추천대로 넣어 금액이 같으면 비율의 끝자리가 달라도 같은 값이다', () => {
    const face = ownFace(
      { entered: { percent: '90.838%', won: '5159656' }, offer: offer('90.839%', '5159656') },
      true
    );
    expect(face.other).toBeNull();
    expect(face.isSame).toBe(true);
  });

  test('넣은 금액을 모르면 추천을 넣은 값처럼 세우지 않고 곁에 둔다', () => {
    const face = ownFace(
      { entered: { percent: null, won: null }, offer: offer('90.839%', '5159656') },
      true
    );
    expect(face.main).toEqual({ kind: 'unknown' });
    expect(face.amount).toBeNull();
    expect(face.other).toEqual({ percent: '90.839%', amount: '5,159,656원' });
  });

  test('기초금액을 몰라 비율이 없어도 넣은 금액은 보인다', () => {
    const face = ownFace(
      { entered: { percent: null, won: '5158122' }, offer: { kind: 'not-computed' } },
      true
    );
    expect(face.main).toEqual({ kind: 'unknown' });
    expect(face.amount).toBe('5,158,122원');
    expect(face.copy).toBeNull();
  });

  test('값이 없는 까닭은 이용권, 계산 전, 값 없음으로 나뉜다', () => {
    const reasonOf = (state: OfferState) => ownFace({ entered: null, offer: state }, true).main;
    expect(reasonOf({ kind: 'locked' })).toEqual({ kind: 'absent', reason: 'outside-pass' });
    expect(reasonOf({ kind: 'not-computed' })).toEqual({ kind: 'absent', reason: 'not-computed' });
    expect(reasonOf({ kind: 'none', byFloorRate: true })).toEqual({
      kind: 'absent',
      reason: 'not-offered'
    });
  });

  test('마감이 지난 공고의 추천은 복사하지 않는다', () => {
    expect(ownFace({ entered: null, offer: offer('90.839%', '5159656') }, false).copy).toBeNull();
  });

  test('하한율 때문에 값이 없는 공고는 그 하한율을 함께 말한다', () => {
    expect(offerNote({ kind: 'none', byFloorRate: true }, '88.0000')).toBe(
      '하한율 88% 공고는 값이 없어요'
    );
    expect(offerNote({ kind: 'none', byFloorRate: false }, '90')).toBeNull();
  });
});
