import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { analysisSample, monthsFrom, schoolSample } from '../__fixtures__/rate-chart-samples';
import { presentRateChart, type RateChartView } from './present-rate-chart';
import { belowFloorDepth, isFarFromFloor, milliOf, type RateNotice } from './rate-values';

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

  test('낙찰이 없는 사업장은 `내 값 낙찰` 항목을 숨기고 있는 사업장은 점 수와 함께 낸다', () => {
    const none = presentRateChart(schoolSample('jinyeong', 'otugi', 12));
    expect(none.legend.some((item) => item.mark === 'mine-won')).toBe(false);
    const won = presentRateChart(schoolSample('daecheong', 'otugi', 24));
    expect(won.legend.find((item) => item.mark === 'mine-won')?.count).toBe('1점');
    // 내가 딴 공고는 낙찰 값 점과 같은 자리라 한 점이 둘을 겸한다.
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

  test('하한미달 점이 셋을 넘으면 점 라벨을 빼고 범례에 가장 낮은 값을 싣는다', () => {
    const view = presentRateChart(schoolSample('jinyeong', 'sinsung', 24));
    expect(view.floorLabels).toEqual([]);
    expect(view.legend.find((item) => item.mark === 'below')).toEqual({
      mark: 'below',
      name: '하한미달',
      count: '5점',
      deepest: { lead: '가장 낮은 값', value: '하한보다 0.240%p 아래' }
    });
  });

  test('라벨 둘이 이웃 달이라 32px보다 밀려야 하면 셋 이하여도 범례로 접는다', () => {
    const view = presentRateChart(schoolSample('daecheong', 'otugi', 24));
    expect(view.floorLabels).toEqual([]);
    expect(view.legend.find((item) => item.mark === 'below')?.deepest).toEqual({
      lead: '가장 낮은 값',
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

/** 넣은 공고 하나의 내 값을 바꾼 심화 분석 표본이다. 금액을 한 자리 빼고 넣은 실제 투찰(사정률 9%대, #788)을 흉내 낸다. */
function withMine(value: string) {
  const input = analysisSample('otugi-6');
  const index = input.notices.findIndex((candidate) => candidate.mine !== null);
  const notices = input.notices.map((candidate, at) =>
    at === index
      ? { ...candidate, mine: { value, unit: 'percentage-points' as const }, mineWon: false }
      : candidate
  );
  return { input: { ...input, notices }, target: notices[index]! };
}

describe('투찰률 그래프 동떨어진 값(#788)', () => {
  test('9%대 내 값 하나가 있어도 세로축은 그 값이 없을 때와 같게 본 구간을 잡는다', () => {
    const plain = presentRateChart(analysisSample('otugi-6'));
    const { input } = withMine('9.126');
    const view = presentRateChart(input);
    expect(view.scale.low).toBeGreaterThan(80_000);
    expect(view.scale.low).toBe(plain.scale.low);
    expect(view.scale.high).toBe(plain.scale.high);
  });

  test('축 밖 점은 버리지 않고 아래 가장자리 세모로 놓고 범례가 `그래프 아래로 벗어난 값 1점`으로 센다', () => {
    const { input, target } = withMine('9.126');
    const view = presentRateChart(input);
    const dot = view.dots.find((candidate) => candidate.key === `${target.id}-mine`)!;
    expect(dot.edge).toBe('low');
    expect(dot.y).toBe(view.scale.bottom);
    expect(dot.tone).toBe('below');
    expect(view.legend.find((item) => item.mark === 'edge-low')).toEqual({
      mark: 'edge-low',
      name: '그래프 아래로 벗어난 값',
      count: '1점',
      deepest: null
    });
    expect(view.summary).toContain('그래프 범위를 벗어난 값 1건');
  });

  test('동떨어진 하한미달은 하한미달 수에는 들고 범례는 `그래프 안 가장 낮은 값`으로 그 값에 끌리지 않는다', () => {
    const plain = presentRateChart(analysisSample('otugi-6'));
    const { input, target } = withMine('9.126');
    const view = presentRateChart(input);
    const wasBelow =
      belowFloorDepth(analysisSample('otugi-6').notices.find((n) => n.id === target.id)!) !== null;
    expect(view.totals.belowFloor).toBe((plain.totals.belowFloor ?? 0) + (wasBelow ? 0 : 1));
    expect(view.legend.find((item) => item.mark === 'below')?.count).toBe(
      `${view.totals.belowFloor}점`
    );
    const deepest = view.legend.find((item) => item.mark === 'below')?.deepest;
    expect(deepest?.value).not.toContain('80.');
    expect(deepest).toEqual({
      ...plain.legend.find((item) => item.mark === 'below')!.deepest!,
      lead: '그래프 안 가장 낮은 값'
    });
  });

  test('달 내 값 평균은 동떨어진 값을 빼고 내고 뺀 수를 달 칸 설명에 남긴다', () => {
    const { input, target } = withMine('9.126');
    const view = presentRateChart(input);
    const key = target.closedOn.toPlainYearMonth().toString();
    const month = view.months.find((candidate) => candidate.month.toString() === key)!;
    expect(month.mineFar).toBe(1);
    expect(month.mineAverage).toBeGreaterThan(85_000);
    expect(view.columns.find((column) => column.key === key)!.title).toContain(
      '하한에서 5%p 넘게 떨어진 값 1건은 내 값 평균에서 뺐어요'
    );
  });

  test('하한에서 5%p 안의 값은 동떨어진 값이 아니라 축 안에 그린다', () => {
    const { input, target } = withMine('86.000');
    const view = presentRateChart(input);
    expect(view.dots.find((candidate) => candidate.key === `${target.id}-mine`)!.edge).toBeNull();
    expect(view.legend.some((item) => item.mark === 'edge-low')).toBe(false);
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

  test('하한에서 5%p를 넘게 떨어진 내 값만 동떨어진 값이다', () => {
    expect(isFarFromFloor(notice('89.268', '9.126'))).toBe(true);
    expect(isFarFromFloor(notice('89.268', '84.268'))).toBe(false);
    expect(isFarFromFloor(notice('89.268', '84.267'))).toBe(true);
    expect(isFarFromFloor(notice('89.268', '94.269'))).toBe(true);
    expect(isFarFromFloor(notice('89.268', null))).toBe(false);
  });

  test('소수 셋째 자리가 아닌 비율은 받지 않는다', () => {
    expect(() => milliOf({ value: '89.1', unit: 'percentage-points' })).toThrow();
  });
});
