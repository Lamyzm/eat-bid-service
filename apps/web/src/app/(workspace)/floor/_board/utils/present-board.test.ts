import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { RateNotice } from '@/entities/rate-chart/utils/rate-values';

import { presentHead } from './present-board';

const notice = (id: string, floor: string, mine: string): RateNotice => ({
  id,
  closedOn: Temporal.PlainDate.from('2026-11-24'),
  label: null,
  floor: { value: floor, unit: 'percentage-points' },
  winning: null,
  mine: { value: mine, unit: 'percentage-points' },
  mineWon: false
});

const months = [Temporal.PlainYearMonth.from('2026-11')];

describe('심화 분석 머리 숫자(#788)', () => {
  test('내 값 평균은 하한에서 5%p 넘게 먼 값을 빼고 내고 뺀 수를 근거 줄에 쓴다', () => {
    const head = presentHead({
      months,
      notices: [
        notice('1', '88.000', '88.100'),
        notice('2', '88.000', '88.300'),
        notice('3', '88.000', '8.821')
      ],
      failed: 0
    });
    const mine = head.cells.find((cell) => cell.mark === 'mine')!;
    expect(mine.value).toBe('88.200%');
    expect(mine.details).toEqual(['넣은 공고 3건', '하한에서 5%p 넘게 떨어진 값 1건 제외']);
    // 하한미달은 실제 투찰이므로 수에서 빼지 않는다.
    expect(head.cells.find((cell) => cell.mark === 'below')!.value).toBe('1건');
  });

  test('동떨어진 값이 없으면 근거 줄을 더하지 않는다', () => {
    const head = presentHead({
      months,
      notices: [notice('1', '88.000', '88.100')],
      failed: 0
    });
    expect(head.cells.find((cell) => cell.mark === 'mine')!.details).toEqual(['넣은 공고 1건']);
  });
});
