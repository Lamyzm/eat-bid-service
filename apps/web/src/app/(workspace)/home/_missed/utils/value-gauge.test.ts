import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { value } from '@/app/(workspace)/home/__fixtures__/home';
import { valueGauge } from './value-gauge';

function missed(input: Partial<ValueMethodMissedAuctionWire> = {}): ValueMethodMissedAuctionWire {
  return {
    auctionId: '100',
    openedAt: '2026-10-27T01:00:00Z',
    organization: { organizationId: '900', label: '새봄초등학교' },
    itemLabel: '육류',
    bidderCount: 36,
    baseAmount: { amount: '6825160.00', currency: 'KRW' },
    floor: value('89.4100'),
    methodValue: value('89.6010'),
    winning: value('90.0250'),
    winner: { supplierPartyId: '7001', name: '주식회사 가나푸드' },
    mine: [{ businessId: '1', value: value('90.5310'), result: 'above-floor' }],
    ...input
  } as ValueMethodMissedAuctionWire;
}

const sides = (auction: ValueMethodMissedAuctionWire) =>
  Object.fromEntries(valueGauge(auction).labels.map((label) => [label.tone, label.side]));

describe('값 자', () => {
  test('가장 낮은 값이 왼쪽 끝, 가장 높은 값이 오른쪽 끝이다', () => {
    const gauge = valueGauge(missed());
    expect(gauge.floor?.place).toBe(0);
    expect(gauge.mine[0]?.place).toBeCloseTo(1);
    expect(gauge.eatbid.place).toBeLessThan(gauge.winning?.place ?? 0);
  });

  test('가까운 두 이름표는 서로 바깥으로 펼치고 멀면 표지 가운데에 세운다', () => {
    const close = sides(missed());
    expect(close.floor).toBe('left');
    expect(close.eatbid).toBe('right');
    expect(close.winning).toBe('center');
    const near = sides(
      missed({ mine: [{ businessId: '1', value: value('90.1000'), result: 'above-floor' }] })
    );
    expect(near.winning).toBe('left');
    expect(near.mine).toBe('right');
  });

  test('내 값이 낙찰값보다 낮으면(하한미달) 내 값 이름표가 왼쪽이다', () => {
    const below = sides(
      missed({ mine: [{ businessId: '1', value: value('89.9000'), result: 'below-floor' }] })
    );
    expect(below.mine).toBe('left');
    expect(below.winning).toBe('right');
  });

  test('사업장이 여럿이면 낙찰값에 가장 가까운 곳에만 이름표를 붙이고 나머지는 점만 둔다', () => {
    const gauge = valueGauge(
      missed({
        mine: [
          { businessId: '1', value: value('91.5000'), result: 'above-floor' },
          { businessId: '2', value: value('90.1000'), result: 'above-floor' },
          { businessId: '3', value: null, result: 'unknown' },
          { businessId: '4', value: value('89.4000'), result: 'below-floor' }
        ]
      })
    );
    expect(gauge.mine.map(({ businessId, rate }) => [businessId, rate])).toEqual([
      ['2', '90.1000'],
      ['4', '89.4000'],
      ['1', '91.5000']
    ]);
    expect(
      gauge.labels.filter(({ tone }) => tone === 'mine').map(({ businessId }) => businessId)
    ).toEqual(['2']);
    // 먼 두 값은 자를 넓히지 않고 자 밖에 남는다. 이름표가 붙은 값과 하한·낙찰값은 자 안이다.
    const [near, below, above] = gauge.mine;
    expect(near?.place).toBeLessThanOrEqual(1);
    expect(below?.place).toBeLessThan(0);
    expect(above?.place).toBeGreaterThan(1);
  });

  test('하한과 낙찰값을 모르면 아는 값만 세운다', () => {
    const bare = missed({ floor: null, winning: null });
    const gauge = valueGauge(bare);
    expect(gauge.floor).toBeNull();
    expect(gauge.winning).toBeNull();
    expect(gauge.labels.map((label) => label.tone).toSorted()).toEqual(['eatbid', 'mine']);
  });

  test('자릿수가 빠진 투찰이 하나 있어도 하한·eatbid·낙찰값의 간격이 뭉개지지 않는다', () => {
    const gauge = valueGauge(
      missed({ mine: [{ businessId: '1', value: value('8.8000'), result: 'below-floor' }] })
    );
    expect(gauge.mine[0]?.place).toBe(0);
    expect((gauge.winning?.place ?? 0) - (gauge.floor?.place ?? 0)).toBeGreaterThan(0.1);
    expect(gauge.labels.find((label) => label.tone === 'mine')?.rate).toBe('8.8000');
  });
});
