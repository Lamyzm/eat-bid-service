import { describe, expect, test } from 'bun:test';

import { awarded, notice, openingDay } from '../__fixtures__/opening-day';
import { openingNotices, type DrawnNotice, type OpeningNotice } from './opening-notice';

function drawn(found: OpeningNotice | undefined): DrawnNotice {
  if (found?.standing !== 'drawn') throw new Error('그림에 그릴 공고가 아니다');
  return found;
}

const flooredAt = (id: string, value: string) =>
  awarded(id, { floorRate: { value, unit: 'percentage-points' } });

describe('하루 응답을 공고 모형으로 옮긴다', () => {
  test('낙찰된 공고는 하한, 낙찰, 넣은 값의 거리를 갖는다', () => {
    const [first] = openingNotices(
      openingDay([awarded('1')], { 1: { above: '0,3,12', below: '5,10' } })
    );
    const shown = drawn(first);
    expect(shown).toMatchObject({
      school: '가온중학교',
      subject: '축산물',
      place: '경남 김해시',
      openingTime: '10:00',
      baseAmount: '10,000,000원',
      floorRate: '하한율 90%',
      group: 90,
      award: { name: '해들푸드' }
    });
    expect([shown.floor.text, shown.award.rate.text]).toEqual(['90.100%', '90.200%']);
    expect([[...shown.above], [...shown.below]]).toEqual([
      [0, 3, 15],
      [5, 15]
    ]);
  });

  test('90%와 88%에서 0.3%p 안의 하한율은 그 상자에 넣고 나머지는 그리지 않는다', () => {
    const rates = ['90.250', '87.745', '84.245'];
    const found = openingNotices(
      openingDay(rates.map((rate, i) => flooredAt(String(i + 1), rate)))
    );
    expect(found.map((one) => (one.standing === 'drawn' ? one.group : one.standing))).toEqual([
      90,
      88,
      'other-rate'
    ]);
  });

  test('하한이나 낙찰을 기초금액 대비 %로 낼 수 없는 공고는 그리지 않는다', () => {
    const [noFloor, noAward] = openingNotices(
      openingDay([
        awarded('1', { floorBaseRate: null }),
        awarded('2', { award: { name: null, baseRate: null } })
      ])
    );
    expect(noFloor?.standing).toBe('other-rate');
    expect(noAward).toMatchObject({
      standing: 'other-rate',
      award: { name: '이름 없는 업체', rate: null }
    });
  });

  test('개찰 전과 유찰 공고는 공고 사실만 갖고, 모르는 이름과 지역을 지어내지 않는다', () => {
    const [waiting, failed] = openingNotices(
      openingDay([
        notice('1', 'scheduled', {
          organizationLabel: null,
          sidoCodeValueId: null,
          sigunguCodeValueId: null
        }),
        notice('2', 'failed')
      ])
    );
    expect(waiting).toMatchObject({
      standing: 'scheduled',
      school: '이름 없는 기관',
      place: null,
      floor: null,
      bidderCount: null
    });
    expect(failed?.standing).toBe('failed');
  });
});
