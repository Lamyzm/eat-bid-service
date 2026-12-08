import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { analysisSample, monthsFrom, schoolSample } from '../__fixtures__/rate-chart-samples';
import { presentRateChart, type RateChartView } from './present-rate-chart';
import { belowFloorDepth, milliOf, type RateNotice } from './rate-values';

function rowSum(view: RateChartView, key: 'below' | 'submitted' | 'notices'): number {
  const row = view.rows.find((candidate) => candidate.key === key);
  if (row === undefined) throw new Error(`줄 없음: ${key}`);
  return row.cells.reduce(
    (total, cell) => total + (cell.text === '–' ? 0 : Number(cell.text.replace(/[^0-9]/g, ''))),
    0
  );
}

describe('투찰률 그래프 달별 칸과 머리 숫자', () => {
  test('학교 12달: 달별 칸 합이 머리 숫자(공고 12건·넣은 공고 12건·하한미달 3건)와 같다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    expect(view.totals).toEqual({ noticeCount: 12, submitted: 12, belowFloor: 3 });
    expect(rowSum(view, 'notices')).toBe(12);
    expect(rowSum(view, 'submitted')).toBe(12);
    expect(rowSum(view, 'below')).toBe(3);
  });

  test('심화 분석 6달: 달별 칸 합이 지역 공고 320건·넣은 공고 273건·하한미달 122건이다', () => {
    const view = presentRateChart(analysisSample('otugi-6'));
    expect(view.totals).toEqual({ noticeCount: 320, submitted: 273, belowFloor: 122 });
    expect(rowSum(view, 'notices')).toBe(320);
    expect(rowSum(view, 'submitted')).toBe(273);
    expect(rowSum(view, 'below')).toBe(122);
    expect(view.rows.map((row) => row.label)).toEqual(['하한미달', '넣은 공고', '지역 공고']);
  });

  test('내 기록 전 달은 내 칸을 –로 두고 합에 넣지 않는다', () => {
    const view = presentRateChart(schoolSample('daecheong', 'otugi', 24));
    const below = view.rows.find((row) => row.key === 'below')!;
    expect(below.cells.slice(0, 12).every((cell) => cell.text === '–')).toBe(true);
    expect(below.cells[12]!.text).toBe('0건');
    expect(view.totals).toEqual({ noticeCount: 13, submitted: 9, belowFloor: 3 });
    expect(rowSum(view, 'submitted')).toBe(9);
  });

  test('창 밖 공고는 조용히 버리지 않고 오류로 멈춘다', () => {
    const input = schoolSample('jinyeong', 'otugi', 12);
    expect(() => presentRateChart({ ...input, months: monthsFrom('2026-01', 6) })).toThrow(
      '창 밖 공고'
    );
  });
});

describe('투찰률 그래프 범례', () => {
  test('넣은 공고가 없는 학교는 내 범례·내 줄을 숨기고 0점 항목을 내지 않는다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'none', 12));
    expect(view.legend.map((item) => item.mark)).toEqual(['winning', 'floor']);
    expect(view.rows.map((row) => row.key)).toEqual(['notices']);
  });

  test('낙찰이 없는 사업장은 `내가 넣은 값 낙찰` 항목을 숨기고 있는 사업장은 점 수와 함께 낸다', () => {
    const none = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    expect(none.legend.some((item) => item.mark === 'mine-won')).toBe(false);
    const won = presentRateChart(schoolSample('daecheong', 'otugi', 24));
    expect(won.legend.find((item) => item.mark === 'mine-won')?.count).toBe('1점');
    // 내가 딴 공고는 낙찰 투찰률 점과 같은 자리라 한 점이 둘을 겸한다.
    expect(won.legend.find((item) => item.mark === 'winning')?.count).toBe('13점');
  });

  test('하한미달 점이 셋 이하이고 자리가 나면 점마다 라벨을 달고 범례에는 점 수만 둔다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    expect(view.floorLabels.map((label) => label.text)).toEqual([
      '하한보다 0.040%p 아래',
      '하한보다 0.080%p 아래',
      '하한보다 0.070%p 아래'
    ]);
    expect(view.legend.find((item) => item.mark === 'below')).toEqual({
      mark: 'below',
      name: '하한미달',
      count: '3점',
      deepest: null
    });
  });

  test('하한미달 점이 셋을 넘으면 점 라벨을 빼고 범례에 가장 깊은 곳을 싣는다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'sinsung', 24));
    expect(view.floorLabels).toEqual([]);
    expect(view.legend.find((item) => item.mark === 'below')).toEqual({
      mark: 'below',
      name: '하한미달',
      count: '5점',
      deepest: { lead: '가장 깊은 곳', value: '하한보다 0.240%p 아래' }
    });
  });

  test('라벨 둘이 이웃 달이라 32px보다 밀려야 하면 셋 이하여도 범례로 접는다', () => {
    const view = presentRateChart(schoolSample('daecheong', 'otugi', 24));
    expect(view.floorLabels).toEqual([]);
    expect(view.legend.find((item) => item.mark === 'below')?.deepest).toEqual({
      lead: '가장 깊은 곳',
      value: '하한보다 0.060%p 아래'
    });
  });
});

describe('투찰률 그래프 점과 선', () => {
  test('학교는 공고 하나가 점 하나이고 하한선은 공고마다 짧은 점선 하나다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    expect(view.dots.filter((dot) => dot.tone === 'winning')).toHaveLength(12);
    expect(view.dots.filter((dot) => dot.tone !== 'winning')).toHaveLength(12);
    expect(view.floorMarks).toHaveLength(12);
    expect(view.lines).toEqual([]);
  });

  test('하한미달 점은 다른 점보다 뒤에 그려 가려지지 않는다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    const firstBelow = view.dots.findIndex((dot) => dot.tone === 'below');
    expect(view.dots.slice(firstBelow).every((dot) => dot.tone === 'below')).toBe(true);
  });

  test('공고 없는 달은 평균 선을 0으로 잇지 않고 끊는다', () => {
    const view = presentRateChart(analysisSample('sinsung-12'));
    const february = view.columns.find((column) => column.key === '2026-02')!;
    for (const line of view.lines) {
      expect(line.markers.some((marker) => marker.x === february.center)).toBe(false);
      expect(
        line.segments.some(
          (segment) => segment.from[0] === february.center || segment.to[0] === february.center
        )
      ).toBe(false);
    }
    // 1월은 지역 공고가 있으나 넣은 공고가 없어 내 선만 끊긴다.
    const january = view.columns.find((column) => column.key === '2026-01')!;
    expect(
      view.lines
        .find((line) => line.key === 'mine')!
        .markers.some((marker) => marker.x === january.center)
    ).toBe(false);
    expect(
      view.lines
        .find((line) => line.key === 'winning')!
        .markers.some((marker) => marker.x === january.center)
    ).toBe(true);
  });

  test('선은 마지막 달에서 끝나고 창 밖으로 늘이지 않는다', () => {
    const view = presentRateChart(analysisSample('otugi-6'));
    const lastCenter = view.columns.at(-1)!.center;
    for (const line of view.lines) {
      expect(Math.max(...line.markers.map((marker) => marker.x))).toBe(lastCenter);
    }
  });

  test('표본 적은 달(공고 5건 미만)의 평균 점은 속 빈 점으로 표시된다', () => {
    const view = presentRateChart(analysisSample('sinsung-12'));
    const december = view.columns.find((column) => column.key === '2025-12')!;
    const mine = view.lines
      .find((line) => line.key === 'mine')!
      .markers.find((marker) => marker.x === december.center);
    expect(mine?.sparse).toBe(true);
  });
});

const notice = (floor: string, mine: string | null): RateNotice => ({
  id: '1',
  closedOn: Temporal.PlainDate.from('2026-12-04'),
  label: null,
  floor: { value: floor, unit: 'percentage-points' },
  winning: null,
  mine: mine === null ? null : { value: mine, unit: 'percentage-points' },
  mineWon: false
});

describe('투찰률 값 셈', () => {
  test('하한과의 거리는 소수 셋째 자리까지 정확히 뺀다', () => {
    expect(belowFloorDepth(notice('89.268', '89.105'))).toBe(163);
    expect(belowFloorDepth(notice('89.268', '89.268'))).toBeNull();
    expect(belowFloorDepth(notice('89.268', null))).toBeNull();
  });

  test('소수 셋째 자리가 아닌 비율은 받지 않는다', () => {
    expect(() => milliOf({ value: '89.1', unit: 'percentage-points' })).toThrow();
  });
});
