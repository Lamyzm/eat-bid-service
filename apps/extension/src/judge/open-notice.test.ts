import { describe, expect, test } from 'bun:test';

import { deskStep, eatTabReplyOf, openNoticeOrderOf, pickEatTab, probeState, type EatDesk, type EatTabCandidate, type EatTabState } from './open-notice';

const NOTICE = '900000000001';
const OTHER = '900000000002';
const EMPTY: EatDesk = { ready: true, signedIn: true, windowOpen: false, requestedId: null, shownId: null, roomLeft: true };
const holding = (id: string, shownId: string | null = id): EatDesk => ({ ...EMPTY, windowOpen: true, requestedId: id, shownId });
const tab = (tabId: number, state: EatTabState, signedIn: boolean): EatTabCandidate => ({ tabId, reply: { state, signedIn } });

describe('eaT 탭 하나에서 할 일', () => {
  test('자리가 비었으면 한 번 열고, 불러오는 동안은 기다렸다가 그 공고가 뜨면 끝난다', () => {
    expect(deskStep(EMPTY, NOTICE, false)).toBe('open');
    expect(deskStep(holding(NOTICE, null), NOTICE, true)).toBe('opening');
    expect(deskStep(holding(NOTICE), NOTICE, true)).toBe('shown');
  });

  test('다른 공고가 열려 있으면 건드리지 않는다', () => {
    expect(deskStep(holding(OTHER), NOTICE, false)).toBe('occupied');
    expect(deskStep(holding(OTHER, null), NOTICE, false)).toBe('occupied');
    expect(deskStep({ ...EMPTY, windowOpen: true }, NOTICE, false)).toBe('occupied');
  });

  test('부탁한 공고와 화면에 뜬 공고가 다르면 화면에 뜬 쪽을 믿는다', () => {
    expect(deskStep({ ...holding(NOTICE), shownId: OTHER }, NOTICE, false)).toBe('occupied');
  });

  test('같은 공고가 이미 열려 있으면 앞으로 가져오기만 한다', () => {
    expect(deskStep(holding(NOTICE), NOTICE, false)).toBe('bring');
    expect(probeState(holding(NOTICE), NOTICE)).toBe('shown');
  });

  test('연 뒤 창이 사라지거나 사용자가 다른 공고로 옮겨 가면 다시 열지 않는다', () => {
    expect(deskStep(EMPTY, NOTICE, true)).toBe('gone');
    expect(deskStep(holding(OTHER, null), NOTICE, true)).toBe('gone');
  });

  test('eaT가 준비되지 않았거나 창이 꽉 찼으면 열지 않는다', () => {
    expect(deskStep({ ...EMPTY, ready: false }, NOTICE, false)).toBe('not-ready');
    expect(deskStep({ ...EMPTY, roomLeft: false }, NOTICE, false)).toBe('occupied');
    expect(probeState(EMPTY, NOTICE)).toBe('free');
  });
});

describe('쓸 eaT 탭 고르기', () => {
  test('같은 공고가 열린 탭이 먼저이고 그다음이 빈 탭이다', () => {
    expect(pickEatTab([tab(1, 'free', true), tab(2, 'shown', true)])).toBe(2);
    expect(pickEatTab([tab(1, 'occupied', true), tab(2, 'free', true)])).toBe(2);
  });

  test('로그인한 탭이 있으면 로그인하지 않은 탭은 쓰지 않는다', () => {
    expect(pickEatTab([tab(1, 'free', false), tab(2, 'free', true)])).toBe(2);
    expect(pickEatTab([tab(1, 'shown', false), tab(2, 'occupied', true)])).toBeNull();
    expect(pickEatTab([tab(1, 'free', false)])).toBe(1);
  });

  test('쓸 탭이 없으면 새 탭을 열게 한다', () => {
    expect(pickEatTab([])).toBeNull();
    expect(pickEatTab([tab(1, 'occupied', true), tab(2, 'not-ready', false)])).toBeNull();
  });
});

describe('주문과 답의 모양', () => {
  test('숫자가 아닌 공고 id나 빠진 칸이 있는 주문은 받지 않는다', () => {
    const order = { noticeId: NOTICE, orderId: 'a', probe: false };
    expect(openNoticeOrderOf({ ...order, type: 'x' })).toEqual(order);
    for (const bad of [null, {}, { ...order, noticeId: "1' || '1" }, { ...order, noticeId: 1 }, { ...order, orderId: '' }, { ...order, probe: 'no' }]) {
      expect(openNoticeOrderOf(bad)).toBeNull();
    }
  });

  test('모르는 상태의 답은 없는 답으로 본다', () => {
    expect(eatTabReplyOf({ state: 'shown', signedIn: true })).toEqual({ state: 'shown', signedIn: true });
    for (const bad of [undefined, null, { state: 'other', signedIn: true }, { state: 'free' }]) expect(eatTabReplyOf(bad)).toBeNull();
  });
});
