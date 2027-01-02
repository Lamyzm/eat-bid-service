import { describe, expect, test } from 'bun:test';

import { ownFace, type OwnValue } from '@/entities/own-value/utils/own-value';

import { copiedIn, copyName, lineOf, moneyText } from './firm-line';

const OFFER: OwnValue['offer'] = { kind: 'value', value: { percent: '89.804%', won: '5100868' } };
const textOf = (own: OwnValue) => moneyText(own, ownFace(own, true), '하한율 88%');

describe('사업장 하나의 줄', () => {
  const own: OwnValue = { entered: null, offer: OFFER };
  const ready = (...ids: (string | null)[]) => ({
    kind: 'ready' as const,
    lines: ids.map((businessId) => ({ businessId, name: '', own }))
  });

  test('고른 사업장의 줄을 찾고, 그 사업장의 답이 없으면 다른 줄로 대신하지 않는다', () => {
    expect(lineOf(ready('301', '302'), '302')?.businessId).toBe('302');
    expect(lineOf(ready('301'), '302')).toBeUndefined();
  });

  test('등록한 사업장이 없는 계정은 이름 없는 한 줄이 선다', () => {
    expect(lineOf(ready(null), null)?.businessId).toBeNull();
    // 사업장이 있는 계정에서 누구를 볼지 모르면 첫 사업장의 금액으로 메우지 않는다.
    expect(lineOf(ready('301'), null)).toBeUndefined();
  });
});

describe('복사한 금액의 이름', () => {
  test('같은 공고라도 사업장이나 금액이 다르면 다른 이름이다', () => {
    expect(copyName('501', '301', '5100868')).not.toBe(copyName('501', '301', '5158122'));
    expect(copyName('501', '301', '5100868')).not.toBe(copyName('501', '302', '5100868'));
  });

  test('복사한 공고의 줄에만 이름을 준다', () => {
    const copied = copyName('501', null, '5100868');
    expect(copiedIn(copied, '501')).toBe(copied);
    expect(copiedIn(copied, '50')).toBeNull();
    expect(copiedIn(null, '501')).toBeNull();
  });
});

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
