import { describe, expect, test } from 'bun:test';

import { NOTICE_RUNS, RESULT_RUNS, TODAY_AS_OF } from '@/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';
import { presentBand } from './present-band';

describe('오늘 수집 시각 띠', () => {
  const band = presentBand({ notices: NOTICE_RUNS, results: RESULT_RUNS, asOf: TODAY_AS_OF });

  test('축은 07~21시이고 두 시간마다 눈금을 둔다', () => {
    expect(band.ticks.map((tick) => tick.label)).toEqual(['8시', '10시', '12시', '14시', '16시', '18시', '20시']);
    expect(band.ticks[0]?.x).toBeCloseTo(1 / 14);
  });

  test('정리 회차는 막대가 아니라 따로 상자로 둔다', () => {
    expect(band.notices).toHaveLength(21);
    expect(band.reconcile).toEqual([{ key: NOTICE_RUNS[0]!.runId, time: '07:00 정리', text: '새 공고 17건' }]);
  });

  test('막대 높이는 갈래 안 가장 큰 회차 대비이고 받은 것 없는 회차는 0이다', () => {
    const tallest = band.notices.find((mark) => mark.height === 1);
    expect(tallest?.label).toBe('08:50 수집 · 새 공고 3건');
    expect(band.notices.find((mark) => mark.label.startsWith('07:10'))?.height).toBe(0);
    expect(band.notices.find((mark) => mark.label.startsWith('08:40'))?.height).toBeCloseTo(1 / 3);
  });

  test('지금 선은 서버 시각에 서고 낭독 문장은 회차 수를 센다', () => {
    expect(band.now).toEqual({ x: (10 * 60 + 40 - 7 * 60) / (14 * 60), label: '10:40' });
    expect(band.summary).toBe('오늘 새 공고 수집 21번, 개찰 결과 수집 4번');
  });

  test('표지를 못 읽으면 지금 선을 그리지 않는다', () => {
    expect(presentBand({ notices: [], results: [], asOf: null }).now).toBeNull();
  });
});
