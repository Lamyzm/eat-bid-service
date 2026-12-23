import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { value } from '@/app/(workspace)/home/__fixtures__/home';
import { valueGaps, valueGauge } from './value-gauge';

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

  test('사업장이 여럿이면 내 값을 낮은 값부터 늘어놓고 낙찰값에 가까운 차례를 함께 낸다', () => {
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
    expect(
      gauge.mine.map(({ businessId, rate, nearness }) => [businessId, rate, nearness])
    ).toEqual([
      ['4', '89.4000', 1],
      ['2', '90.1000', 0],
      ['1', '91.5000', 2]
    ]);
    // 자 위에는 낙찰 이름표만 남아 내 값의 이름과 겹치지 않는다.
    expect(gauge.labels.map((label) => label.tone).toSorted()).toEqual([
      'eatbid',
      'floor',
      'winning'
    ]);
  });

  test('하한과 낙찰값을 모르면 아는 값만 세우고 차이를 지어내지 않는다', () => {
    const bare = missed({ floor: null, winning: null });
    const gauge = valueGauge(bare);
    expect(gauge.floor).toBeNull();
    expect(gauge.winning).toBeNull();
    expect(gauge.labels.map((label) => label.tone).toSorted()).toEqual(['eatbid', 'mine']);
    expect(valueGaps(bare)).toEqual({ aboveFloor: null, belowWinning: null });
  });

  test('차이는 십진 그대로 뺀다', () => {
    expect(valueGaps(missed())).toEqual({ aboveFloor: '0.191', belowWinning: '0.424' });
  });

  test('차이는 화면에 보이는 셋째 자리까지의 값끼리 뺀 것과 같다', () => {
    // 화면에는 `90.869%`와 `90.876%`로 선다. 원래 값끼리 빼면 0.0061이라 0.006으로 보인다.
    const near = missed({ methodValue: value('90.8699'), winning: value('90.8760') });
    expect(valueGaps(near).belowWinning).toBe('0.007');
  });

  test('하한과 거의 같은 값은 보이는 자리에서 하한보다 낮아져도 하한과의 차이가 0이다', () => {
    // 화면에는 `하한 89.240%`와 `eatbid 값 89.239%`로 선다. 부호를 떼면 `하한보다 0.001%p 높고`가 된다.
    const close = missed({ methodValue: value('89.2399'), floor: value('89.2396') });
    expect(valueGaps(close).aboveFloor).toBe('0');
  });

  test('눈금은 세 개에서 열 개 사이이고 자 안에 있다', () => {
    for (const rate of ['89.4500', '90.5310', '92.0000', '95.0000', '100.0000']) {
      const { ticks } = valueGauge(
        missed({ mine: [{ businessId: '1', value: value(rate), result: 'above-floor' }] })
      );
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(8);
      expect(ticks.every((tick) => tick.place >= -1e-6 && tick.place <= 1 + 1e-6)).toBe(true);
    }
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
