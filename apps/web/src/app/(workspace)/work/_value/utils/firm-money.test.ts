import { describe, expect, test } from 'bun:test';

import { ownFace, type OwnValue } from '@/entities/own-value/utils/own-value';

import { moneyText } from './firm-money';

const OFFER: OwnValue['offer'] = { kind: 'value', value: { percent: '89.804%', won: '5100868' } };
const textOf = (own: OwnValue) => moneyText(own, ownFace(own, true), '하한율 88%');

describe('금액 자리의 글', () => {
  test('넣기 전에는 추천 금액을, 넣은 뒤에는 넣은 금액을 적는다', () => {
    expect(textOf({ entered: null, offer: OFFER })).toBe('5,100,868원');
    expect(textOf({ entered: { percent: '90.812%', won: '5158122' }, offer: OFFER })).toBe(
      '5,158,122원'
    );
  });

  test('넣은 금액을 모르면 추천 금액을 넣은 금액처럼 세우지 않는다', () => {
    expect(textOf({ entered: { percent: null, won: null }, offer: OFFER })).toBe('넣은 금액 모름');
  });

  test('하한율과 이용권 때문에 금액이 없으면 그 까닭을 적는다', () => {
    expect(textOf({ entered: null, offer: { kind: 'none', byFloorRate: true } })).toBe(
      '하한율 88%'
    );
    expect(textOf({ entered: null, offer: { kind: 'locked' } })).toBe('이용권 없음');
  });

  test('까닭을 모르거나 아직 계산 전이면 비운다', () => {
    expect(textOf({ entered: null, offer: { kind: 'none', byFloorRate: false } })).toBeNull();
    expect(textOf({ entered: null, offer: { kind: 'not-computed' } })).toBeNull();
  });
});
