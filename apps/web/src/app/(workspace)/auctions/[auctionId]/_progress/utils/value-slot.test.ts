import { describe, expect, test } from 'bun:test';

import type { OfferFace } from '@/entities/own-value/utils/offer-face';

import { valueSlot } from './value-slot';

const offer: OfferFace = {
  head: 'eatbid 추천',
  main: { kind: 'value', text: '88.123%', isOffer: false },
  amount: '1,000,000원',
  reason: null,
  copy: null,
  below: null
};
const rebid = { auctionId: '7', day: '1월 4일', time: '월요일 10:00 개찰', waiting: false };
const input = { failed: false, name: '가나푸드', offer, rebid: null, unread: false };

describe('첫 칸의 둘째 자리', () => {
  test('개찰 전에는 고른 사업장의 값이 선다', () => {
    expect(valueSlot(input)).toEqual({ kind: 'offer', name: '가나푸드', face: offer });
  });

  test('유찰된 공고에는 넣을 값 대신 재공고가 서고, 재공고가 없으면 비운다', () => {
    expect(valueSlot({ ...input, failed: true, rebid }).kind).toBe('rebid');
    expect(valueSlot({ ...input, failed: true }).kind).toBe('none');
  });

  test('사업장을 못 읽은 것과 등록한 사업장이 없는 것을 나눈다', () => {
    const empty = { ...input, name: null, offer: null };
    expect(valueSlot({ ...empty, unread: true }).kind).toBe('read-failed');
    expect(valueSlot(empty).kind).toBe('none');
  });
});
