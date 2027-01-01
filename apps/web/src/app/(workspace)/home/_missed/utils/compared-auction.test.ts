import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { value } from '@/app/(workspace)/home/__fixtures__/home';
import { comparedAuction, shortDay, wholeWon } from './compared-auction';

type Entry = ResultAuctionRowWire['mine'][number];

const methods = (rate: string | null, won = false, belowFloor = false): Entry['methods'] => ({
  selected: rate === null ? null : { value: value(rate), won, belowFloor },
  k2: null,
  b0: null,
  v6: null
});
const entry = (
  businessId: string,
  rate: string,
  input: Partial<Pick<Entry, 'result' | 'methods'>> = {}
): Entry => ({
  businessId,
  value: value(rate),
  result: 'above-floor',
  methods: methods(null),
  ...input
});

const row = (mine: Entry[], input: Partial<ResultAuctionRowWire> = {}): ResultAuctionRowWire => ({
  auctionId: '100',
  openedAt: '2026-12-04T01:00:00Z',
  organization: { organizationId: '900', label: '새봄초등학교' },
  itemLabel: '육류',
  bidderCount: 36,
  baseAmount: { amount: '6825160.00', currency: 'KRW' },
  floorRate: { value: '90.000', unit: 'percentage-points' },
  floor: value('89.4100'),
  winning: value('90.0250'),
  winner: { supplierPartyId: '7001', name: '주식회사 가나푸드' },
  result: 'above-floor',
  own: value('90.5310'),
  methods: methods('89.6010', true),
  mine,
  ...input
});

describe('결과 공고 한 줄에서 보일 사업장의 짝', () => {
  test('내 값도 eatbid 값도 낙찰인 사업장이 맨 앞이다', () => {
    const shown = comparedAuction(
      row([
        entry('1', '90.5000', { methods: methods('89.6010', true) }),
        entry('2', '90.0250', { result: 'won', methods: methods('90.0200', true) })
      ])
    );
    expect(shown).toMatchObject({
      businessId: '2',
      mine: '90.0250',
      isMineWinning: true,
      eatbid: { rate: '90.0200' }
    });
    expect(shown.others).toEqual([{ businessId: '1', rate: '90.5000', isBelowFloor: false }]);
  });

  test('하한미달은 %로 견주지 않고 서버의 판정을 옮긴다', () => {
    const floor = '89.4100';
    const shown = comparedAuction(
      row(
        [
          entry('1', floor, { result: 'below-floor', methods: methods(floor, false, true) }),
          entry('2', floor, { result: 'below-floor' }),
          entry('3', floor)
        ],
        { methods: methods(floor, false, true) }
      )
    );
    expect(shown).toMatchObject({ isMineBelowFloor: true, eatbid: { isBelowFloor: true } });
    expect(shown.others.map(({ isBelowFloor }) => isBelowFloor)).toEqual([true, false]);
  });

  test('유찰된 공고는 서버가 유찰이라고만 답하므로 하한미달을 %로 가린다', () => {
    const failed = (businessId: string, rate: string) =>
      entry(businessId, rate, { result: 'failed' });
    const mine = [failed('1', '89.4099'), failed('2', '89.4100')];
    const shown = comparedAuction(row(mine, { winning: null, winner: null, result: 'failed' }));
    expect(shown.isMineBelowFloor).toBe(true);
    expect(shown.others).toEqual([{ businessId: '2', rate: '89.4100', isBelowFloor: false }]);
    // 하한을 모르면 하한미달이라고 하지 않는다.
    expect(comparedAuction(row(mine, { floor: null })).isMineBelowFloor).toBe(false);
  });

  test('eatbid 값만 낙찰이면 낙찰이 되는 값 가운데 가장 낮은 사업장이다', () => {
    const shown = comparedAuction(
      row([
        entry('1', '90.5000', { methods: methods('89.8000', true) }),
        entry('2', '91.0000', { methods: methods('89.6010', true) }),
        entry('3', '90.1000')
      ])
    );
    expect(shown.businessId).toBe('2');
    expect(shown.eatbid?.rate).toBe('89.6010');
    expect(shown.isMineWinning).toBe(false);
  });

  test('낙찰한 사업장에 eatbid 값이 없으면 공고의 대표 값을 세운다', () => {
    const shown = comparedAuction(row([entry('1', '90.0250', { result: 'won' })]));
    expect(shown.businessId).toBe('1');
    expect(shown.eatbid?.rate).toBe('89.6010');
  });

  test('아무도 낙찰이 아니면 낙찰값에 가장 가까운 사업장이고, 모르는 값은 비워 둔다', () => {
    const shown = comparedAuction(
      row([entry('1', '90.1000'), entry('2', '91.0000')], {
        methods: methods(null),
        winner: null,
        floor: null
      })
    );
    expect(shown).toMatchObject({ businessId: '1', eatbid: null, winnerName: null, floor: null });
  });

  test('개찰한 날은 한국 날짜이고 짧은 날짜와 원 단위 금액으로 줄인다', () => {
    const shown = comparedAuction(
      row([entry('1', '90.1000')], { openedAt: '2026-12-03T15:30:00Z' })
    );
    expect(shown.openedOn).toBe('2026-12-04');
    expect(shortDay(shown.openedOn)).toBe('12.4');
    expect(wholeWon('5449680.00')).toBe('5449680');
  });
});
