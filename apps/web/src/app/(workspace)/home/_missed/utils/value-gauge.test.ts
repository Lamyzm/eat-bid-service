import { describe, expect, test } from 'bun:test';

import type { ComparedAuction } from './compared-auction';
import { valueGauge } from './value-gauge';

type Shown = Parameters<typeof valueGauge>[0];

const auction = (input: Partial<ComparedAuction> = {}): Shown => ({
  businessId: '1',
  floor: '89.4100',
  winning: '90.0250',
  eatbid: { rate: '89.6010', amount: '6115000.00', isBelowFloor: false },
  mine: '90.5310',
  isMineBelowFloor: false,
  isMineWinning: false,
  others: [],
  ...input
});

const sides = (shown: Shown) =>
  Object.fromEntries(valueGauge(shown).labels.map((label) => [label.tone, label.side]));

describe('값 자', () => {
  test('가장 낮은 값이 왼쪽 끝, 가장 높은 값이 오른쪽 끝이다', () => {
    const gauge = valueGauge(auction());
    expect(gauge.floor?.place).toBe(0);
    expect(gauge.mine[0]?.place).toBeCloseTo(1);
    expect(gauge.eatbid?.place).toBeLessThan(gauge.winning?.place ?? 0);
  });

  test('가까운 두 이름표는 서로 바깥으로 펼치고 멀면 표지 가운데에 세운다', () => {
    const far = sides(auction());
    expect(far['floor']).toBe('left');
    expect(far['eatbid']).toBe('right');
    expect(far['winning']).toBe('center');
    const near = sides(auction({ mine: '90.1000' }));
    expect(near['winning']).toBe('left');
    expect(near['mine']).toBe('right');
  });

  test('내 값이 낙찰값보다 낮으면 내 값 이름표가 왼쪽이다', () => {
    const below = sides(auction({ mine: '89.9000' }));
    expect(below['mine']).toBe('left');
    expect(below['winning']).toBe('right');
  });

  test('사업장이 여럿이면 표에 선 사업장에만 이름표를 붙이고 나머지는 점만 둔다', () => {
    const gauge = valueGauge(
      auction({
        businessId: '2',
        mine: '90.1000',
        others: [
          { businessId: '4', rate: '89.3000', isBelowFloor: true },
          { businessId: '1', rate: '91.5000', isBelowFloor: false }
        ]
      })
    );
    expect(gauge.mine.map(({ businessId, rate }) => [businessId, rate])).toEqual([
      ['2', '90.1000'],
      ['4', '89.3000'],
      ['1', '91.5000']
    ]);
    expect(
      gauge.labels.filter(({ tone }) => tone === 'mine').map(({ businessId }) => businessId)
    ).toEqual(['2']);
    // 먼 두 값은 자를 넓히지 않고 자 밖에 남는다. 이름표가 붙은 값과 하한·낙찰값은 자 안이다.
    const [near, below, above] = gauge.mine;
    expect(near?.place).toBeLessThanOrEqual(1);
    expect(below).toMatchObject({ isBelowFloor: true });
    expect(below?.place).toBeLessThan(0);
    expect(above?.place).toBeGreaterThan(1);
  });

  test('%가 하한과 같아도 서버가 하한미달이라고 한 값은 속을 비운다', () => {
    const gauge = valueGauge(
      auction({
        mine: '89.4100',
        isMineBelowFloor: true,
        eatbid: { rate: '89.4100', amount: '6102000.00', isBelowFloor: false },
        others: [{ businessId: '4', rate: '89.4100', isBelowFloor: true }]
      })
    );
    expect(gauge.mine.map(({ isBelowFloor }) => isBelowFloor)).toEqual([true, true]);
    expect(gauge.eatbid?.isBelowFloor).toBe(false);
  });

  test('내 값이 낙찰값이면 낙찰 표지 하나가 둘을 말한다', () => {
    const won = valueGauge(auction({ mine: '90.0250', isMineWinning: true }));
    expect(won.mine).toEqual([]);
    expect(won.labels.map(({ tone }) => tone).toSorted()).toEqual(['eatbid', 'floor', 'winning']);
  });

  test('하한과 낙찰값을 모르면 아는 값만 세운다', () => {
    const gauge = valueGauge(auction({ floor: null, winning: null }));
    expect(gauge.floor).toBeNull();
    expect(gauge.winning).toBeNull();
    expect(gauge.labels.map((label) => label.tone).toSorted()).toEqual(['eatbid', 'mine']);
  });

  test('자릿수가 빠진 투찰이 하나 있어도 하한·eatbid·낙찰값의 간격이 뭉개지지 않는다', () => {
    const gauge = valueGauge(auction({ mine: '8.8000' }));
    expect(gauge.mine[0]?.place).toBe(0);
    expect((gauge.winning?.place ?? 0) - (gauge.floor?.place ?? 0)).toBeGreaterThan(0.1);
    expect(gauge.labels.find((label) => label.tone === 'mine')?.rate).toBe('8.8000');
  });
});
