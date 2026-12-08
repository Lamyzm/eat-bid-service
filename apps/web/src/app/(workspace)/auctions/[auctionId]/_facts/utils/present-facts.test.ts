import { describe, expect, test } from 'bun:test';

import { detailAuction } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/detail';
import type { AuctionOutcome } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import { awardRuleText, kstDateTime, presentFacts, presentHead } from './present-facts';

const before: AuctionOutcome = {
  phase: 'before-open',
  floor: null,
  winning: null,
  winnerName: null,
  entries: null
};

const awarded: AuctionOutcome = {
  phase: 'awarded',
  floor: '89.1000',
  winning: '89.4000',
  winnerName: '합성 업체 2',
  entries: [
    { key: '1', rank: 1, supplierPartyId: '1', name: 'a', rate: '88.9000', state: 'below' },
    { key: '2', rank: 2, supplierPartyId: '2', name: 'b', rate: '89.4000', state: 'won' },
    { key: '3', rank: 3, supplierPartyId: '3', name: 'c', rate: '89.6000', state: 'above' }
  ]
};

describe('공고 사실 판', () => {
  test('개찰 전에는 하한선·명단이 개찰 뒤라는 말을 한 칸에 한 번만 둔다', () => {
    const view = presentFacts(detailAuction(), before);
    expect(view.cells).toEqual([
      { key: 'pending', label: '하한선 · 명단', value: '개찰 뒤', sub: null, tone: 'plain' }
    ]);
  });

  test('명단 대기도 한 칸에 한 번만 둔다', () => {
    const view = presentFacts(detailAuction(), { ...before, phase: 'waiting' });
    expect(view.cells.map((cell) => cell.value)).toEqual(['명단 대기']);
  });

  test('낙찰이면 낙찰 업체·낙찰 값·하한선·하한미달과 분모를 낸다', () => {
    const view = presentFacts(detailAuction(), awarded);
    expect(view.cells.map((cell) => [cell.label, cell.value, cell.sub])).toEqual([
      ['낙찰 업체', '합성 업체 2', null],
      ['낙찰 값', '89.400%', null],
      ['하한선', '89.100%', null],
      ['하한미달', '1곳', '참여 3곳 · 하한 위 2곳']
    ]);
  });

  test('eaT 사실 줄은 마감·개찰을 KST 요일과 함께 쓰고 모르는 값은 모름이다', () => {
    const view = presentFacts(detailAuction({ openedAt: null, floorRate: null }), before);
    expect(view.facts).toEqual([
      { label: '마감', value: '모름' },
      { label: '개찰', value: '모름' },
      { label: '기초금액', value: '1,000,000원' },
      { label: '하한율', value: '모름' },
      { label: '품목', value: '축산' },
      { label: '공고번호', value: 'E261204-000001-0' }
    ]);
    expect(kstDateTime('2026-12-04T02:00:00Z')).toBe('2026-12-04(금) 11:00');
  });

  test('낙찰방식은 eaT 글 그대로 두고 비운 하한율 자리만 채운다', () => {
    expect(awardRuleText(detailAuction())).toBe('예정가격의 89.1% 이상 최저가');
    expect(awardRuleText(detailAuction({ awardLabel: '적격심사' }))).toBe('적격심사');
    expect(awardRuleText(detailAuction({ floorRate: null }))).toBeNull();
  });

  test('머리는 학교 이름과 단계·시각이다', () => {
    expect(presentHead(detailAuction(), awarded)).toEqual({
      organization: '칠산초등학교',
      title: '12월 축산물 구매',
      phaseText: '개찰 끝 · 2026-12-04(금) 11:00'
    });
  });
});
